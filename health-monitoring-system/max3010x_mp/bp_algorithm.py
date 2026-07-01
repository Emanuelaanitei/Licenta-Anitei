"""
Estimarea tensiunii arteriale din caracteristici morfologice PPG.
Bazat pe semnalul infrarosu de la senzorul MAX30102.
Necesita calibrare prealabila cu bp_calibrate.py pe PC.
"""

# Coeficienti de regresie - se inlocuiesc dupa calibrare
# Forma: BP = A * pulse_width + B * augmentation_index + C * amplitude + D
SYSTOLIC_COEFFS  = (0.250737, -0.126936, 0.077174, 108.134126)
DIASTOLIC_COEFFS = (0.031888, 0.012179, 0.008599, 78.898346)

BP_INVALID = -1


def _find_peaks(signal, min_height, min_distance):
    peaks = []
    i = 1
    n = len(signal)
    while i < n - 1:
        if signal[i] > min_height and signal[i] > signal[i - 1] and signal[i] > signal[i + 1]:
            if not peaks or (i - peaks[-1]) >= min_distance:
                peaks.append(i)
        i += 1
    return peaks


def extract_ppg_features(ir_buffer):
    """
    Extrage caracteristici morfologice din fereastra IR PPG.
    Returneaza (pulse_width, augmentation_index, amplitude) sau None daca semnalul e invalid.
    """
    n = len(ir_buffer)
    if n < 10:
        return None

    # Elimina componenta DC (media semnalului)
    mean_val = sum(ir_buffer) // n
    ac = [v - mean_val for v in ir_buffer]

    # Calculeaza amplitudinea componentei AC
    ac_max = max(ac)
    ac_min = min(ac)
    amplitude = ac_max - ac_min

    # Semnal prea slab - deget pozitionat gresit
    if amplitude < 100:
        return None

    # Detecteaza varful principal al pulsului
    threshold = amplitude // 4
    peaks = _find_peaks(ac, threshold, 8)
    if not peaks:
        return None

    peak_idx = peaks[0]
    peak_val = ac[peak_idx]

    # Pulse Width la 50% din amplitudine
    half = peak_val // 2
    left = peak_idx
    while left > 0 and ac[left] > half:
        left -= 1
    right = peak_idx
    while right < n - 1 and ac[right] > half:
        right += 1
    pulse_width = right - left

    # Augmentation Index - raportul dintre unda reflectata si unda principala
    aug_index = 0
    if peak_idx + 3 < n:
        segment = ac[peak_idx:]
        sub_threshold = max(threshold // 3, 10)
        sub_peaks = _find_peaks(segment, sub_threshold, 3)
        if sub_peaks:
            second_peak = segment[sub_peaks[0]]
            if peak_val > 0:
                aug_index = int((second_peak * 100) // peak_val)

    return pulse_width, aug_index, amplitude


def estimate_blood_pressure(ir_buffer):
    """
    Estimeaza tensiunea sistolica si diastolica din buffer-ul IR PPG.
    Returneaza (systolic, diastolic) sau (BP_INVALID, BP_INVALID) daca nu se poate calcula.
    """
    features = extract_ppg_features(ir_buffer)
    if features is None:
        return BP_INVALID, BP_INVALID

    pw, aix, amp = features

    a, b, c, d = SYSTOLIC_COEFFS
    systolic = int(a * pw + b * aix + c * amp + d)

    a, b, c, d = DIASTOLIC_COEFFS
    diastolic = int(a * pw + b * aix + c * amp + d)

    # Validare fiziologica
    if not (60 <= systolic <= 200):
        return BP_INVALID, BP_INVALID
    if not (40 <= diastolic <= 130):
        return BP_INVALID, BP_INVALID
    if systolic <= diastolic:
        return BP_INVALID, BP_INVALID

    return systolic, diastolic