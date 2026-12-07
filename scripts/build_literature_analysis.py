#!/usr/bin/env python3
"""核对公开证据目录与来源；--verify-private 另核 SI 原件，不输出受限载荷。"""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(private=False):
    content = read("portal/legacy/student/content/demo-content.json")
    catalog = read("portal/legacy/student/content/literature-analysis.json")
    sources = {s["source_id"]: s for s in content["sources"]}
    si = read("metadata/literature_supplements.json")["supplements"][0]
    source_shas = {s: sources[s]["source_sha256"] for s in sources}
    source_shas[si["source_id"]] = si["sha256"]
    public = read("metadata/public_sources.json")["files"]
    for sid, source in sources.items():
        assert public[source["source_path"]] == source["source_sha256"], sid
        assert digest(ROOT / source["source_path"]) == source["source_sha256"], sid
    supplement = content["notebook"]["supplementary_sources"][0]
    assert (
        supplement["source_sha256"] == si["sha256"]
        and supplement["source_url"] == si["source_url"]
    )
    records = {r["id"]: r for r in content["data_query"]["records"]}
    assert len(records) == len(content["data_query"]["records"])
    measurements = 0
    for record in records.values():
        assert record["source_id"] in source_shas, record["id"]
        assert record["location"] and record["boundary"], record["id"]
        roles = set()
        for m in record.get("measurements", []):
            assert (
                m["role"] not in roles and m["unit"] and m["data_nature"]
            ), record["id"]
            assert (
                m["value"] is None or isinstance(m["value"], (int, float))
            ), record["id"]
            assert not m["data_nature"].startswith("restricted_SI"), record["id"]
            roles.add(m["role"])
            measurements += 1
    ids = set()
    visual = Counter()
    kinds = Counter()
    for item in catalog["evidence"]:
        sid = item["source_id"]
        eid = item["evidence_id"]
        assert eid not in ids, eid
        ids.add(eid)
        kinds[item["kind"]] += 1
        assert item["source_sha256"] == source_shas[sid], eid
        for key in (
            "locator",
            "usage",
            "analysis_task",
            "supports",
            "cannot_support",
            "data_nature",
            "quality_status",
            "teacher_review_status",
            "evaluation_basis",
            "report_target",
        ):
            assert item.get(key), f"{eid}: {key}"
        assert item["teacher_review_status"] == "pending_teacher_review"
        assert item["usage"] in ("core", "extended", "background")
        assert all(ref in records for ref in item["dq_refs"]), eid
        if item["kind"] in ("figure", "table"):
            visual[sid] += 1
        view = item["view"]
        if sid == si["source_id"]:
            assert (
                view["kind"] == "external_official_docx"
                and view["url"] == si["source_url"]
            )
            assert (
                item["public_redistribution_authorized"] is False
                and item["public_asset"] is None
            )
            assert "data/raw/" not in json.dumps(item)
        else:
            assert (
                view["kind"] == "pdf_page"
                and view["url"] == f'./api/paper/{sid}#page={item["pdf_page"]}'
            )
    assert dict(visual) == {
        "Pei2019": 10,
        "Zhang2015": 11,
        "Niu2024": 17,
        "Niu2024-SI1": 24,
    }, dict(visual)
    assert (
        len(
            {
                e["figure"]
                for e in catalog["evidence"]
                if e["source_id"] == si["source_id"]
            }
        )
        == 7
    )
    for group in content["notebook"]["condition_groups"]:
        assert (
            records[group["recordId"]]["condition_group"]["id"] == group["id"]
        ), group["id"]
        assert records[group["recordId"]]["route"] == group["route"]
    for route in ("R1", "R2", "R3"):
        assert all(
            eid in ids
            for eid in content["notebook"]["route_inquiry"][route]["evidenceIds"]
        )
    private_result = "not_requested"
    if private:
        p = ROOT / si["local_path"]
        assert p.is_file(), "SI缺失；显式核对不能静默跳过"
        assert digest(p) == si["sha256"], "SI SHA变化"
        with zipfile.ZipFile(p) as z:
            xml = ET.fromstring(z.read("word/document.xml"))
            text = "".join(
                el.text or ""
                for el in xml.iter(
                    "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"
                )
            )
            for label in (
                "Fig. S1",
                "Fig. S2",
                "Fig. S3",
                "Fig. S4",
                "Table S1",
                "Table S2",
                "Table S3",
            ):
                assert label in text, label
        private_result = "sha_and_7_asset_labels_verified_not_scientific_review"
    return {
        "ok": True,
        "source_pdfs": 3,
        "evidence_entries": len(ids),
        "visual_entries": sum(visual.values()),
        "visual_by_source": dict(visual),
        "other_evidence": len(ids) - sum(visual.values()),
        "SI_PCR_leaf_panels": 16,
        "dq_records": len(records),
        "measurement_roles": measurements,
        "condition_groups": len(content["notebook"]["condition_groups"]),
        "private_SI": private_result,
        "teacher_approved": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    # --check 仅为兼容旧命令行而保留（代码不读取该值）；核对始终无条件执行。
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify-private", action="store_true")
    args = parser.parse_args()
    print(json.dumps(check(args.verify_private), ensure_ascii=False, indent=2))
