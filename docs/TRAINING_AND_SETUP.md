# HundiVision — Model Training, Fine-Tuning & Local Setup Guide

## 1. Architecture Overview

HundiVision uses a **two-stage detection + multi-era classification** architecture engineered for Temple Hundi (money bank) counting:

1. **Stage 1 — Coin Localization & NMS (`YOLOv8s` / `YOLOv11s` or OpenCV Hough + Sobel Rim Verification)**
   - Detects tight bounding boxes around every coin regardless of obverse (Ashoka Pillar) or reverse orientation.
   - Applies class-agnostic Non-Maximum Suppression (`IoU = 0.45`) and concentric rim deduplication so bi-metallic outer/inner rings are never double-counted.
2. **Stage 2 — Fine-Grained Multi-Era INR Classifier (`ConvNeXt-Tiny` / `ResNet-34` ONNX)**
   - Classifies each normalized crop across 6 denominations (`₹20`, `₹10`, `₹5`, `₹2`, `₹1`, `50p`) and all 4 RBI series eras:
     - **Early 2000s & Legacy Series:** Cupronickel/steel circular & 11-sided `₹1`/`₹2`, thick `₹5`, legacy `50p`
     - **2007–2011 Hasta Mudra Series:** Early `₹10` bi-metallic, Hasta Mudra `₹1`/`₹2`/`50p`
     - **2011–2018 Rupee Symbol Series:** Brass `₹5`, Rupee-symbol steel `₹1`/`₹2`, standard `₹10`
     - **2019–Present Grain Motif Series:** Grain motif `₹1`–`₹10` and **12-edged (dodecagonal) bi-metallic `₹20`**
3. **Human-in-the-Loop Confidence Gate & Audit Engine (`Python Decimal`)**
   - Any coin below the configurable threshold (default `80%`) is highlighted in amber and queued for one-click verification or reassignment.
   - All totals use `decimal.Decimal` and Indian lakh/crore grouping (`₹1,24,560.50`).

---

## 2. Dataset Collection & Class Taxonomy

### Recommended Class Schema
Keep **localization single-class (`coin`)** or 6-class (`20_inr`, `10_inr`, `5_inr`, `2_inr`, `1_inr`, `50p_inr`) for Stage 1, and use a **24-sub-class taxonomy** `(denomination × side × era)` during Stage 2 fine-tuning, collapsing logits back to the 6 denominations at inference.

### Real-World Hundi Sampling Checklist
- Capture **both Obverse (Ashoka Lion Capital) and Reverse (denomination)** equally across every series.
- Include **4+ tray backgrounds**: brushed stainless steel, dark wood, red/saffron temple cloth, and matte plastic sorting bins.
- Collect **edge-case donations**: heavy green verdigris/oxidation on brass `₹5` and `₹10`, blackened steel `₹1`/`₹2`, commemorative editions, and tightly packed coins.
- **Scale Anchor:** Maintain consistent overhead camera height (~35–45 cm) or include a known-size reference tray marker so `px/mm` separates 27.0 mm `₹10`/`₹20` from 23.0 mm `₹5` and 19.0 mm `50p`.

---

## 3. Augmentations for Worn, Tarnished & Hundi Conditions

Use `albumentations` to synthesize realistic hundi wear without distorting coin circularity/polygon geometry:

```python
import albumentations as A
import cv2

hundi_train_transforms = A.Compose([
    # Full orientation invariance (coins drop at random angles)
    A.RandomRotate90(p=0.5),
    A.Rotate(limit=180, border_mode=cv2.BORDER_REFLECT_101, p=0.8),
    # Tarnish, brass oxidation, and temple lighting drift
    A.ColorJitter(brightness=0.32, contrast=0.30, saturation=0.35, hue=0.05, p=0.85),
    A.CLAHE(clip_limit=2.5, p=0.35),
    # Simulate temple oil smudges, scratches, and partial coin dirt occlusion
    A.CoarseDropout(num_holes_range=(1, 4), hole_height_range=(8, 22), hole_width_range=(8, 22), p=0.4),
    A.RandomShadow(shadow_roi=(0, 0, 1, 1), num_shadows_limit=(1, 2), p=0.35),
    # Camera motion & indoor sensor noise
    A.OneOf([
        A.GaussianBlur(blur_limit=(3, 5), p=1.0),
        A.MotionBlur(blur_limit=5, p=1.0),
    ], p=0.25),
    A.GaussNoise(std_range=(0.02, 0.08), p=0.35),
])
```

**Tip for `₹20` vs `₹10` Separation:** Preserve outer rim pixels (`10%` crop padding around every YOLO box) so the Stage 2 classifier and 12th radial harmonic descriptor see all 12 dodecagonal edges of the `₹20` coin.

---

## 4. Training & Exporting Custom Weights

### Stage 1: Train YOLOv11 Coin Detector
```bash
pip install ultralytics albumentations onnxruntime
yolo detect train \
  data=hundi_inr_coins.yaml \
  model=yolo11s.pt \
  imgsz=960 \
  epochs=120 \
  batch=16 \
  mosaic=0.7 \
  mixup=0.15 \
  degrees=180.0 \
  hsv_v=0.35 \
  project=runs/hundi_detect
```

### Stage 2: Export & Mount Weights in FastAPI
1. Copy `runs/hundi_detect/train/weights/best.pt` to `backend/fastapi_service/weights/hundi_yolov11s_coins.pt`.
2. Export your Stage 2 classifier to ONNX (`inr_era_convnext_tiny.onnx`) and copy it to `backend/fastapi_service/weights/`.
3. Configure environment variables before launching FastAPI:
   ```bash
   export HUNDI_YOLO_WEIGHTS=weights/hundi_yolov11s_coins.pt
   export HUNDI_CLASSIFIER_WEIGHTS=weights/inr_era_convnext_tiny.onnx
   ```

---

## 5. Step-by-Step Local Setup

### Option A: Live Full-Stack App (React + Node/OpenCV + Python)
```bash
npm install
npm run dev
# Opens http://localhost:3000 with live OpenCV WASM detection & Python Decimal accounting
```

### Option B: Standalone Python FastAPI Vision Microservice
```bash
cd backend/fastapi_service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```
Verify `/api/analyze-coins` with curl:
```bash
curl -X POST http://localhost:8000/api/analyze-coins \
  -F "file=@../../src/assets/images/hundi_tray_modern_1796543464334.jpg" \
  -F "confidenceThreshold=0.80"
```
