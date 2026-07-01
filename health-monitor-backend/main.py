import os
import json
import threading
from datetime import datetime, timezone, timedelta

from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
import bcrypt
from pydantic import BaseModel
import uvicorn
import paho.mqtt.client as mqtt
from influxdb_client import InfluxDBClient, Point
from influxdb_client.client.write_api import SYNCHRONOUS
from dotenv import load_dotenv
import csv
import io

load_dotenv()

# Config InfluxDB
INFLUXDB_URL = os.getenv("INFLUXDB_URL", "http://localhost:8086")
INFLUXDB_TOKEN = os.getenv("INFLUXDB_TOKEN")
INFLUXDB_ORG = os.getenv("INFLUXDB_ORG")
INFLUXDB_BUCKET = os.getenv("INFLUXDB_BUCKET")

# Config MQTT
MQTT_BROKER = os.getenv("MQTT_BROKER", "localhost")
MQTT_PORT = int(os.getenv("MQTT_PORT", 1883))
MQTT_TOPIC_SENSORS = os.getenv("MQTT_TOPIC_SENSORS", "health/sensors")
MQTT_TOPIC_PPG_RAW = os.getenv("MQTT_TOPIC_PPG_RAW", "health/ppg_raw")

# Config JWT
SECRET_KEY = "health-monitor-secret-key-2024"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 ore

# Un singur utilizator - username: admin, parola: utilizator
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD_HASH = "$2b$12$sTrxU7nMkFVF92q.Zejl3e3u.dWgcTN2zDjXQLVmESsvRbQHhXLTO"

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


class Token(BaseModel):
    access_token: str
    token_type: str


# InfluxDB client
influx_client = InfluxDBClient(
    url=INFLUXDB_URL,
    token=INFLUXDB_TOKEN,
    org=INFLUXDB_ORG,
)
write_api = influx_client.write_api(write_options=SYNCHRONOUS)
query_api = influx_client.query_api()

app = FastAPI(title="Health Monitor Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Autentificare ──────────────────────────────────────────────────────────────

def verify_password(plain_password, hashed_password):
    return bcrypt.checkpw(
        plain_password.encode('utf-8'),
        hashed_password.encode('utf-8')
    )


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token invalid sau expirat",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
        return username
    except JWTError:
        raise credentials_exception


# ── InfluxDB helpers ───────────────────────────────────────────────────────────

def write_sensor_data(data: dict):
    try:
        point = (
            Point("vital_signs")
            .field("heart_rate_bpm", float(data["heart_rate_bpm"]))
            .field("spo2_percent", float(data["spo2_percent"]))
            .field("outside_temperature_c", float(data["outside_temperature_c"]))
            .field("object_temperature_c", float(data["object_temperature_c"]))
        )
        if data.get("systolic_bp") is not None:
            point = point.field("systolic_bp", float(data["systolic_bp"]))
        if data.get("diastolic_bp") is not None:
            point = point.field("diastolic_bp", float(data["diastolic_bp"]))

        point = point.time(datetime.now(timezone.utc), "ns")
        write_api.write(bucket=INFLUXDB_BUCKET, org=INFLUXDB_ORG, record=point)
        print(f"Saved to InfluxDB: HR={data['heart_rate_bpm']} SpO2={data['spo2_percent']}")
        print(f"BP: SYS={data.get('systolic_bp')} DIA={data.get('diastolic_bp')}")
    except Exception as e:
        print(f"InfluxDB write error: {e}")


def write_ppg_raw(data: dict):
    try:
        point = (
            Point("ppg_raw")
            .field("hr", float(data.get("hr", 0)))
            .field("ir_json", json.dumps(data.get("ir", [])))
            .time(datetime.now(timezone.utc), "ns")
        )
        write_api.write(bucket=INFLUXDB_BUCKET, org=INFLUXDB_ORG, record=point)
        print("Saved PPG raw to InfluxDB")
    except Exception as e:
        print(f"InfluxDB PPG write error: {e}")


# ── MQTT ───────────────────────────────────────────────────────────────────────

def on_message(client, userdata, msg):
    try:
        payload = json.loads(msg.payload.decode())

        if msg.topic == MQTT_TOPIC_SENSORS:
            if "status" in payload:
                print(f"Lifecycle event: {payload['status']}")
                return
            write_sensor_data(payload)

        elif msg.topic == MQTT_TOPIC_PPG_RAW:
            write_ppg_raw(payload)

    except Exception as e:
        print(f"MQTT message error: {e}")


def start_mqtt():
    client = mqtt.Client()
    client.on_message = on_message
    try:
        client.connect(MQTT_BROKER, MQTT_PORT, 60)
        client.subscribe(MQTT_TOPIC_SENSORS)
        client.subscribe(MQTT_TOPIC_PPG_RAW)
        print(f"MQTT connected to {MQTT_BROKER}:{MQTT_PORT}")
        client.loop_forever()
    except Exception as e:
        print(f"MQTT connection error: {e}")


mqtt_thread = threading.Thread(target=start_mqtt, daemon=True)
mqtt_thread.start()


# ── Endpoints ──────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"status": "ok", "message": "Health Monitor Backend"}


@app.post("/token", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    if form_data.username != ADMIN_USERNAME:
        raise HTTPException(status_code=400, detail="Username sau parola gresite")
    if not verify_password(form_data.password, ADMIN_PASSWORD_HASH):
        raise HTTPException(status_code=400, detail="Username sau parola gresite")

    access_token = create_access_token(data={"sub": form_data.username})
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/measurements")
def get_measurements(hours: int = 24, current_user: str = Depends(get_current_user)):
    try:
        query = f'''
        from(bucket: "{INFLUXDB_BUCKET}")
          |> range(start: -{hours}h)
          |> filter(fn: (r) => r._measurement == "vital_signs")
          |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
          |> sort(columns: ["_time"], desc: true)
        '''
        tables = query_api.query(query, org=INFLUXDB_ORG)
        results = []
        for table in tables:
            for record in table.records:
                results.append({
                    "time": record.get_time().isoformat(),
                    "heart_rate_bpm": record.values.get("heart_rate_bpm"),
                    "spo2_percent": record.values.get("spo2_percent"),
                    "outside_temperature_c": record.values.get("outside_temperature_c"),
                    "object_temperature_c": record.values.get("object_temperature_c"),
                })
        return {"count": len(results), "data": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/measurements/export")
def export_csv(hours: int = 24, current_user: str = Depends(get_current_user)):
    try:
        query = f'''
        from(bucket: "{INFLUXDB_BUCKET}")
          |> range(start: -{hours}h)
          |> filter(fn: (r) => r._measurement == "vital_signs")
          |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
          |> sort(columns: ["_time"], desc: false)
        '''
        tables = query_api.query(query, org=INFLUXDB_ORG)

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "timestamp",
            "heart_rate_bpm",
            "spo2_percent",
            "outside_temperature_c",
            "object_temperature_c",
        ])

        for table in tables:
            for record in table.records:
                writer.writerow([
                    record.get_time().isoformat(),
                    record.values.get("heart_rate_bpm", ""),
                    record.values.get("spo2_percent", ""),
                    record.values.get("outside_temperature_c", ""),
                    record.values.get("object_temperature_c", ""),
                ])

        output.seek(0)
        filename = f"health_data_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/stats")
def get_stats(hours: int = 24, current_user: str = Depends(get_current_user)):
    try:
        query = f'''
        from(bucket: "{INFLUXDB_BUCKET}")
          |> range(start: -{hours}h)
          |> filter(fn: (r) => r._measurement == "vital_signs")
          |> filter(fn: (r) => r._field == "heart_rate_bpm" or
                               r._field == "spo2_percent" or
                               r._field == "object_temperature_c" or
                               r._field == "systolic_bp" or
                               r._field == "diastolic_bp")
        '''
        tables = query_api.query(query, org=INFLUXDB_ORG)

        stats = {}
        for table in tables:
            values = [r.get_value() for r in table.records if r.get_value() is not None]
            if values:
                field_name = table.records[0].get_field() if table.records else "unknown"
                stats[field_name] = {
                    "min": round(min(values), 2),
                    "max": round(max(values), 2),
                    "avg": round(sum(values) / len(values), 2),
                    "count": len(values),
                }

        return {"hours": hours, "stats": stats}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=os.getenv("BACKEND_HOST", "0.0.0.0"),
        port=int(os.getenv("BACKEND_PORT", 8000)),
        reload=True,
    )
