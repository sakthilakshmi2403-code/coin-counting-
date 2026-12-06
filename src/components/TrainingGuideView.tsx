import { INR_DENOMINATIONS, INR_SPECS } from '../lib/inrSpecs';

export function TrainingGuideView() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
      {/* Multi-Era RBI Coin Matrix */}
      <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h1 className="text-lg font-display font-bold text-stone-900 dark:text-white">
          Multi-Era Indian Rupee Coin Specifications &amp; Vision Architecture
        </h1>
        <p className="mt-1 text-xs text-stone-600 dark:text-slate-400 max-w-3xl">
          Covers both obverse (Ashoka Lion Capital) and reverse faces across Early 2000s Legacy,
          2007–2011 Hasta Mudra, 2011–2018 Rupee Symbol, and 2019–Present Grain Motif series.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400 text-left">
                <th className="py-2 font-medium">Denomination</th>
                <th className="py-2 font-medium">Diameter</th>
                <th className="py-2 font-medium">Alloy &amp; Edge Geometry</th>
                <th className="py-2 font-medium">Supported RBI Series</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {INR_DENOMINATIONS.map((denom) => {
                const spec = INR_SPECS[denom];
                return (
                  <tr key={denom}>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-center w-9 py-0.5 rounded text-[11px] font-mono font-semibold mr-2 ${spec.badgeBgClass} ${spec.badgeTextClass}`}
                      >
                        {spec.shortLabel}
                      </span>
                      <span className="font-medium text-stone-900 dark:text-slate-100">
                        {spec.label}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-stone-700 dark:text-slate-300 whitespace-nowrap">
                      {spec.nominalDiameterMm.toFixed(1)} mm ({spec.minDiameterMm}–{spec.maxDiameterMm})
                    </td>
                    <td className="py-2.5 pr-3 text-stone-700 dark:text-slate-300">
                      {spec.shapeNote}
                    </td>
                    <td className="py-2.5 text-stone-600 dark:text-slate-400">
                      {spec.supportedEras.join(' · ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Architecture + Training Tips Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-display font-bold text-stone-900 dark:text-white">
            FastAPI Vision Service &amp; Endpoints
          </h2>
          <p className="mt-1 text-xs text-stone-600 dark:text-slate-400">
            Standalone microservice included at <code className="font-mono">backend/fastapi_service/main.py</code> with
            YOLOv8/YOLOv11 + ONNX classifier weight hooks and mock fallback mode.
          </p>

          <pre className="mt-3 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 p-3 text-[11px] font-mono text-stone-800 dark:text-slate-200 overflow-x-auto">
{`POST /api/analyze-coins
Response JSON:
{
  "mode": "yolo_twostage | opencv_python | mock_fallback",
  "coins": [
    {
      "id": 1,
      "bbox": [168, 84, 174, 174],
      "denomination": "20",
      "series_era": "2019–Present Grain Motif Series",
      "confidence": 0.98,
      "isDodecagonal": true,
      "reviewStatus": "auto_verified"
    }
  ],
  "summary": { "totalCoins": 9, "totalValueFormatted": "₹57.00" },
  "warnings": []
}`}
          </pre>

          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-slate-300 mb-1.5">
              Local FastAPI Launch Commands
            </h3>
            <pre className="rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 p-3 text-[11px] font-mono text-stone-800 dark:text-slate-200 overflow-x-auto">
{`cd backend/fastapi_service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export HUNDI_YOLO_WEIGHTS=weights/hundi_yolov11s_coins.pt
export HUNDI_CLASSIFIER_WEIGHTS=weights/inr_era_convnext_tiny.onnx
uvicorn main:app --host 0.0.0.0 --port 8000 --reload`}
            </pre>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-display font-bold text-stone-900 dark:text-white">
            Model Training &amp; Hundi Tarnish Augmentations
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs text-stone-700 dark:text-slate-300 list-disc pl-4">
            <li>
              <strong>Stage 1 (YOLOv11s @ 960px):</strong> Train class-agnostic coin detector with
              180° rotation and NMS IoU 0.45 so bi-metallic rings never double-count.
            </li>
            <li>
              <strong>Stage 2 (ConvNeXt-Tiny / ResNet-34):</strong> Crop with 10% rim padding so the
              12-edged dodecagonal rim of ₹20 remains intact against circular ₹10.
            </li>
            <li>
              <strong>Real-World Hundi Augmentations:</strong> Apply hue/saturation jitter, CLAHE,
              RandomShadow, and CoarseDropout to simulate brass verdigris, ash, oil, and wear.
            </li>
          </ul>

          <pre className="mt-3 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 p-3 text-[11px] font-mono text-stone-800 dark:text-slate-200 overflow-x-auto">
{`yolo detect train data=hundi_inr_coins.yaml model=yolo11s.pt \\
  imgsz=960 epochs=120 degrees=180.0 hsv_v=0.35 mosaic=0.7

# Albumentations tarnish & wear augmentation pipeline
A.Compose([
  A.Rotate(limit=180, p=0.8),
  A.ColorJitter(brightness=0.32, contrast=0.30, saturation=0.35, p=0.85),
  A.CoarseDropout(num_holes_range=(1, 4), p=0.4),
  A.RandomShadow(num_shadows_limit=(1, 2), p=0.35),
])`}
          </pre>
          <p className="mt-2.5 text-[11px] text-stone-500 dark:text-slate-400">
            Full documentation available in <code className="font-mono">docs/TRAINING_AND_SETUP.md</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
