"""
CÔNG CỤ DEV — KHÔNG NẰM TRONG BUNDLE PRODUCTION.
Trình đọc ID3 độc lập dùng thư viện Python `mutagen` để xác minh file MP3 đầu ra
từ `embedMp3Tags` (đọc title, artist, comment và kiểm tra không có tag ID3 nhân đôi).

Cách chạy:
  python scripts/verify-id3.py <file1.mp3> [file2.mp3 ...]
"""

import json
import sys
from mutagen.id3 import ID3


def inspect_mp3(path: str) -> dict:
    tags = ID3(path)
    tit2 = tags.get("TIT2")
    tpe1 = tags.get("TPE1")
    comm_frames = tags.getall("COMM")
    title = str(tit2.text[0]) if tit2 and tit2.text else ""
    artist = str(tpe1.text[0]) if tpe1 and tpe1.text else ""
    comment = str(comm_frames[0].text[0]) if comm_frames and comm_frames[0].text else ""

    # Kiểm tra ngay sau ID3v2 header không xuất hiện thêm 1 header "ID3" thứ hai (tránh nhân đôi tag)
    with open(path, "rb") as f:
        raw = f.read()
    has_duplicate_id3 = False
    payload_offset = 0
    if len(raw) >= 10 and raw[:3] == b"ID3":
        flags = raw[5]
        size = ((raw[6] & 0x7F) << 21) | ((raw[7] & 0x7F) << 14) | ((raw[8] & 0x7F) << 7) | (raw[9] & 0x7F)
        payload_offset = 10 + size + (10 if (flags & 0x10) else 0)
        if payload_offset + 3 <= len(raw) and raw[payload_offset : payload_offset + 3] == b"ID3":
            has_duplicate_id3 = True

    return {
        "file": path,
        "id3Version": f"2.{tags.version[1]}.{tags.version[2]}",
        "title": title,
        "artist": artist,
        "comment": comment,
        "commCount": len(comm_frames),
        "payloadOffset": payload_offset,
        "totalBytes": len(raw),
        "hasDuplicateId3": has_duplicate_id3,
    }


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    paths = sys.argv[1:]
    if not paths:
        print("Usage: python scripts/verify-id3.py <file1.mp3> [file2.mp3 ...]")
        sys.exit(1)
    out = [inspect_mp3(p) for p in paths]
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
