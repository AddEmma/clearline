import asyncio
import sys
from pathlib import Path

import edge_tts

VOICE = "en-US-AvaNeural"
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "tour-audio"

SCRIPTS: dict[str, str] = {
    "dept-dashboard": "Start on your department dashboard to see open requests, schedule health, and recent updates at a glance.",
    "dept-submit": "Submit a feature or three-step data export request with attachments. Your department is assigned automatically.",
    "dept-ai": "Or describe what you need to the AI Assistant. It spots duplicates and drafts a structured brief.",
    "dept-requests-list": "In Requests, search globally, filter by status or type, and sort every item in List view.",
    "dept-board": "Switch to Board view to track six clear stages, plus declined and withdrawn items kept below.",
    "dept-timeline": "Timeline view maps committed dates, rough estimates, next reviews, and overdue requests right around today.",
    "dept-details": "Open any request to view its timing journey, specs, attachments, full history, or withdraw it yourself.",
    "dept-workspace": "Check the bell for live alerts and email toggles, press slash to search, or switch to dark mode.",
    "pm-dashboard": "Monitor every department from one dashboard with clickable metrics, scorecards, and live schedule feeds.",
    "pm-all-requests": "Filter across all teams, eight statuses, and request types, or click Review right from the list.",
    "pm-board": "Board view tracks Backlog through Closed across every department. Click any card or pencil to triage.",
    "pm-timeline": "Spot upcoming and overdue milestones around today, trace shifted dates, and jump straight into Review.",
    "pm-compliance": "Review specs, attachments, and data exports, then complete compliance screening before moving forward.",
    "pm-triage": "Set status, priority, release stage, estimate or committed dates, and a required reason.",
    "pm-ai-guide": "Preview the department AI Assistant to see how teams draft briefs. Submission stays limited to requesters.",
    "pm-workspace": "Press slash to search across teams, check the notifications bell for submissions, or toggle dark mode.",
    "pm-users": "Open your Account menu anytime to manage Vitara user roles, departments, access, or reset demo data.",
}


def mp3_duration_seconds(data: bytes) -> float:
    i = 0
    if data[:3] == b"ID3" and len(data) >= 10:
        i = 10 + (
            (data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]
        )
    dur = 0.0
    bitrates_v1_l3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
    bitrates_v2_l3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
    sr_v1 = [44100, 48000, 32000, 0]
    sr_v2 = [22050, 24000, 16000, 0]
    sr_v25 = [11025, 12000, 8000, 0]
    while i + 4 <= len(data):
        if data[i] == 0xFF and (data[i + 1] & 0xE0) == 0xE0:
            ver = (data[i + 1] >> 3) & 3
            layer = (data[i + 1] >> 1) & 3
            br_i = (data[i + 2] >> 4) & 15
            sr_i = (data[i + 2] >> 2) & 3
            pad = (data[i + 2] >> 1) & 1
            if layer == 1 and br_i not in (0, 15) and sr_i != 3:
                if ver == 3:
                    br, sr, spf = bitrates_v1_l3[br_i] * 1000, sr_v1[sr_i], 1152
                    flen = int(144 * br / sr) + pad
                elif ver == 2:
                    br, sr, spf = bitrates_v2_l3[br_i] * 1000, sr_v2[sr_i], 576
                    flen = int(72 * br / sr) + pad
                elif ver == 0:
                    br, sr, spf = bitrates_v2_l3[br_i] * 1000, sr_v25[sr_i], 576
                    flen = int(72 * br / sr) + pad
                else:
                    i += 1
                    continue
                dur += spf / sr
                i += flen
                continue
        i += 1
    return dur


async def synthesize(text: str, out_path: Path, rate: str) -> float:
    communicate = edge_tts.Communicate(text, voice=VOICE, rate=rate)
    audio_bytes = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            audio_bytes.extend(chunk["data"])
    if not audio_bytes:
        raise RuntimeError(f"No audio bytes received for {out_path.name}")
    raw = bytes(audio_bytes)
    out_path.write_bytes(raw)
    return mp3_duration_seconds(raw)


async def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    failures: list[str] = []
    for clip_id, text in SCRIPTS.items():
        out_path = OUT_DIR / f"{clip_id}.mp3"
        rate = "+0%"
        if out_path.exists() and out_path.stat().st_size > 0:
            dur = mp3_duration_seconds(out_path.read_bytes())
        else:
            dur = await synthesize(text, out_path, rate)
        if dur > 6.5:
            rate = "+8%"
            dur = await synthesize(text, out_path, rate)
        if dur > 6.5:
            rate = "+14%"
            dur = await synthesize(text, out_path, rate)
        size = out_path.stat().st_size if out_path.exists() else 0
        status = "OK" if size > 0 and dur <= 6.6 else "TOO_LONG"
        print(f"{clip_id:20s} | rate={rate:4s} | dur={dur:4.2f}s | {size:6d} bytes | {status}")
        if status != "OK":
            failures.append(f"{clip_id} (dur={dur:.2f}s, size={size})")

    if failures:
        print("FAILED clips:", ", ".join(failures), file=sys.stderr)
        return 1
    print(f"Generated {len(SCRIPTS)} clips in {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
