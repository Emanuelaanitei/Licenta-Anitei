"""
Script de calibrare pentru estimarea tensiunii arteriale.
Ruleaza pe PC. Asculta datele PPG raw prin MQTT si le coreleaza
cu masuratorile tensiometrului introduse manual.

Utilizare:
1. Porneste ESP32-ul si incepe o sesiune de masurare
2. Ruleaza acest script
3. La fiecare fereastra PPG primita, introduce valorile tensiometrului
4. Dupa minimum 15-20 masuratori, apasa Ctrl+C pentru a calcula coeficientii
5. Copiaza coeficientii generati in max3010x_mp/bp_algorithm.py
"""

import json
import csv
import os
from datetime import datetime
import paho.mqtt.client as mqtt

MQTT_BROKER = "localhost"
MQTT_PORT = 1883
MQTT_TOPIC_PPG = "health/ppg_raw"
OUTPUT_CSV = "calibration_data.csv"

samples = []


def extract_features(ir_buffer):
    n = len(ir_buffer)
    if n < 10:
        return None

    mean_val = sum(ir_buffer) / n
    ac = [v - mean_val for v in ir_buffer]
    ac_max = max(ac)
    ac_min = min(ac)
    amplitude = ac_max - ac_min

    if amplitude < 100:
        return None

    threshold = amplitude / 4
    peaks = []
    for i in range(1, n - 1):
        if ac[i] > threshold and ac[i] > ac[i-1] and ac[i] > ac[i+1]:
            if not peaks or (i - peaks[-1]) >= 8:
                peaks.append(i)

    if not peaks:
        return None

    peak_idx = peaks[0]
    peak_val = ac[peak_idx]
    half = peak_val / 2

    left = peak_idx
    while left > 0 and ac[left] > half:
        left -= 1
    right = peak_idx
    while right < n - 1 and ac[right] > half:
        right += 1
    pulse_width = right - left

    aug_index = 0
    if peak_idx + 3 < n:
        segment = ac[peak_idx:]
        sub_peaks = []
        for i in range(1, len(segment) - 1):
            if segment[i] > threshold / 3 and segment[i] > segment[i-1] and segment[i] > segment[i+1]:
                if not sub_peaks or (i - sub_peaks[-1]) >= 3:
                    sub_peaks.append(i)
        if sub_peaks and peak_val > 0:
            aug_index = (segment[sub_peaks[0]] / peak_val) * 100

    return pulse_width, aug_index, amplitude


def on_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload.decode())
        ir = data.get("ir", [])
        hr = data.get("hr")

        features = extract_features(ir)
        if features is None:
            print("Fereastra PPG invalida, ignorata.")
            return

        pw, aix, amp = features
        print(f"\nDate PPG primite | HR: {hr} BPM")
        print(f"  Pulse Width:         {pw} esantioane ({pw * 40} ms)")
        print(f"  Augmentation Index:  {aix:.1f}%")
        print(f"  Amplitudine:         {amp:.0f}")
        print("Introdu valorile tensiometrului (Enter pentru a sari):")

        sys_input = input("  Sistolica (mmHg): ").strip()
        dia_input = input("  Diastolica (mmHg): ").strip()

        if not sys_input or not dia_input:
            print("Sarit.")
            return

        systolic = int(sys_input)
        diastolic = int(dia_input)

        if not (60 <= systolic <= 200) or not (40 <= diastolic <= 130):
            print("Valori in afara intervalului fiziologic, ignorate.")
            return

        sample = {
            "timestamp": datetime.now().isoformat(),
            "pulse_width": pw,
            "augmentation_index": aix,
            "amplitude": amp,
            "hr": hr,
            "systolic": systolic,
            "diastolic": diastolic,
        }
        samples.append(sample)

        file_exists = os.path.exists(OUTPUT_CSV)
        with open(OUTPUT_CSV, "a", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=sample.keys())
            if not file_exists:
                writer.writeheader()
            writer.writerow(sample)

        print(f"Salvat. Total esantioane colectate: {len(samples)}")

    except Exception as e:
        print(f"Eroare: {e}")


def compute_coefficients():
    try:
        import numpy as np
    except ImportError:
        print("Instaleaza numpy: pip install numpy")
        return

    if len(samples) < 5:
        print(f"Prea putine esantioane ({len(samples)}). Ai nevoie de minimum 5.")
        return

    X = np.array([
        [s["pulse_width"], s["augmentation_index"], s["amplitude"], 1.0]
        for s in samples
    ])
    y_sys = np.array([s["systolic"] for s in samples])
    y_dia = np.array([s["diastolic"] for s in samples])

    coeffs_sys, _, _, _ = np.linalg.lstsq(X, y_sys, rcond=None)
    coeffs_dia, _, _, _ = np.linalg.lstsq(X, y_dia, rcond=None)

    pred_sys = X @ coeffs_sys
    pred_dia = X @ coeffs_dia
    mae_sys = float(np.mean(np.abs(pred_sys - y_sys)))
    mae_dia = float(np.mean(np.abs(pred_dia - y_dia)))

    print("\n" + "=" * 50)
    print("COEFICIENTI DE REGRESIE CALCULATI")
    print("=" * 50)
    print(f"\nEroare medie absoluta sistolica:  {mae_sys:.1f} mmHg")
    print(f"Eroare medie absoluta diastolica: {mae_dia:.1f} mmHg")
    print("\nCopiaza in max3010x_mp/bp_algorithm.py:")
    print(f"\nSYSTOLIC_COEFFS  = ({coeffs_sys[0]:.6f}, {coeffs_sys[1]:.6f}, {coeffs_sys[2]:.6f}, {coeffs_sys[3]:.6f})")
    print(f"DIASTOLIC_COEFFS = ({coeffs_dia[0]:.6f}, {coeffs_dia[1]:.6f}, {coeffs_dia[2]:.6f}, {coeffs_dia[3]:.6f})")


def main():
    print("=" * 50)
    print("Script calibrare tensiune arteriala")
    print("=" * 50)
    print(f"Broker MQTT: {MQTT_BROKER}:{MQTT_PORT}")
    print(f"Date salvate in: {OUTPUT_CSV}")
    print("Apasa Ctrl+C pentru a termina si a calcula coeficientii.\n")

    client = mqtt.Client()
    client.on_message = on_message
    client.connect(MQTT_BROKER, MQTT_PORT, 60)
    client.subscribe(MQTT_TOPIC_PPG)
    print("Conectat la broker MQTT. Asteapta date PPG...\n")

    try:
        client.loop_forever()
    except KeyboardInterrupt:
        print("\n\nOprire...")
        compute_coefficients()


if __name__ == "__main__":
    main()