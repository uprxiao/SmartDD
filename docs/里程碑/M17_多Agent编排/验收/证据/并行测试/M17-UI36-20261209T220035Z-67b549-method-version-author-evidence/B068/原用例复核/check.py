import hashlib
import json
from pathlib import Path
import tarfile

repo = Path("/Users/hx/hx/hxWork/SmartDD")
miles = repo / "docs/里程碑"
m17 = miles / "M17_多Agent编排"
m18 = miles / "M18_Bots数字员工"
evidence = m17 / "验收/证据"
dev29 = evidence / "M17-M18_DEV29_20261208"
current = Path("/private/tmp/M17-UI35-20261209T214434Z-4d646b-software-author-admission")
current_source = current / "build-source"


def load(path):
    return json.loads(path.read_text())


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def data_sha(value):
    return hashlib.sha256(value).hexdigest()


def original_case(path, case):
    lines = path.read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("#### " + case))
    end = next(i for i in range(start, len(lines)) if lines[i].startswith("- **实际：**"))
    return start + 1, lines[start:end]


old_contract = m18 / "验收/历史/测试用例_A2.0_执行前_20261207.md"
current_contract = m18 / "验收/测试用例.md"
first_contract = m18 / "验收/历史/测试用例_A1.1_20261205.md"
line, contract = original_case(old_contract, "M18-B068")
assert contract == original_case(current_contract, "M18-B068")[1]
first_line, first_case = original_case(first_contract, "M18-B068")
assert "经审 manifest v1/v2" in first_case[3] and "经审 manifest v1/v2" in contract[3]
baseline_path = evidence / "M17-M18_开发基线_20261207/baseline.json"
baseline = load(baseline_path)
assert baseline["documentSnapshots"][str(current_contract.relative_to(repo))]["newSha256"] == sha(old_contract)

asset_paths = (
    "src/main/core/bots/official-role-sources.json",
    "src/main/core/bots/official-seeds.ts",
    "src/main/core/bots/official-methods.ts",
    "resources/bot-methods/manifest.json",
)

index_path = dev29 / "manifest.json"
index = load(index_path)
indexed = {entry["path"]: entry for entry in index["files"]}
relative_files = (
    "DEV06-initial-source-manifest.json",
    "DEV06-initial-source-overlay.tar.gz",
    "DEV29-source-manifest.json",
    "DEV29-source-overlay.tar.gz",
    "DEV29-previous-postbuild.json",
    "DEV29-postbuild.json",
    "packaged-binaries-sha256.json",
    "DEV29-upgrade-prep-retry.mjs",
    "DEV29-upgrade-E/old-green/result.json",
    "DEV29-upgrade-E/red/result.json",
    "DEV29-upgrade-E/green/result.json",
    "DEV29-upgrade-E/green/manual-preview.png",
    "DEV29-upgrade-E/green/manual-updated.png",
    "DEV29-upgrade-E/green-prep-retry/result.json",
    "DEV29-upgrade-E/new-configuration-proof.json",
    "DEV29-upgrade-E/post-data-check.json",
)
for relative in relative_files:
    p = dev29 / relative
    assert p.stat().st_size == indexed[relative]["bytes"]
    assert sha(p) == indexed[relative]["sha256"], relative

old_manifest_path = dev29 / "DEV06-initial-source-manifest.json"
new_manifest_path = dev29 / "DEV29-source-manifest.json"
old_manifest = load(old_manifest_path)
new_manifest = load(new_manifest_path)
assert old_manifest["approvedAssets"] == new_manifest["approvedAssets"]
assert len(old_manifest["approvedAssets"]) == 19
assert sha(old_manifest_path) == index["sourceManifestSha256"]["DEV06-initial"]
assert sha(new_manifest_path) == index["sourceManifestSha256"]["DEV29"]

archive_bytes = {}
archive_asset_hashes = {}
for tag, manifest, name in (
    ("old", old_manifest, "DEV06-initial-source-overlay.tar.gz"),
    ("new", new_manifest, "DEV29-source-overlay.tar.gz"),
):
    entries = {x["path"]: x["sha256"] for x in manifest["overlay"] + manifest["approvedAssets"]}
    with tarfile.open(dev29 / name) as archive:
        members = {m.name: m for m in archive.getmembers()}
        assert len(members) == len(archive.getmembers())
        assert set(entries) == set(members)
        contents = {}
        for path, expected in entries.items():
            assert members[path].isfile(), path
            with archive.extractfile(members[path]) as stream:
                contents[path] = stream.read()
            assert data_sha(contents[path]) == expected, path
        archive_bytes[tag] = contents
    archive_asset_hashes[tag] = {p: entries.get(p) for p in asset_paths}

assert archive_asset_hashes["old"][asset_paths[0]] == archive_asset_hashes["new"][asset_paths[0]]
assert archive_asset_hashes["old"][asset_paths[1]] != archive_asset_hashes["new"][asset_paths[1]]
assert b"kind:'recommendation',methodKey" in archive_bytes["old"][asset_paths[1]]
assert b"kind:'catalog',capabilityId" in archive_bytes["new"][asset_paths[1]]
assert archive_asset_hashes["old"][asset_paths[3]] is None
assert not any(path.startswith("resources/bot-methods/") for path in archive_bytes["old"])

current_assets = {p: sha(current_source / p) for p in asset_paths}
assert current_assets == archive_asset_hashes["new"], current_assets
for asset in new_manifest["approvedAssets"]:
    assert sha(current_source / asset["path"]) == asset["sha256"], asset["path"]

old_build = load(dev29 / "DEV29-previous-postbuild.json")
new_build = load(dev29 / "DEV29-postbuild.json")
old_ui = load(dev29 / "DEV29-upgrade-E/old-green/result.json")
new_ui = load(dev29 / "DEV29-upgrade-E/green/result.json")
retry_ui = load(dev29 / "DEV29-upgrade-E/green-prep-retry/result.json")
fault_ui = load(dev29 / "DEV29-upgrade-E/red/result.json")
packed = load(dev29 / "packaged-binaries-sha256.json")
for build, ui, source, binary_key in (
    (old_build, old_ui, old_manifest_path, "DEV29-previous"),
    (new_build, new_ui, new_manifest_path, "DEV29"),
):
    assert build["buildExit"] == 0
    assert ui["asarSHA256"] == packed[binary_key]["Resources/app.asar"] == build["binaries"]["Resources/app.asar"]
    assert build["manifestSHA256"] == sha(source)
    assert all(rec["exit"]["code"] == 0 and rec["exit"]["signal"] is None
               for rec in ui["exits"])
assert retry_ui["asarSHA256"] == new_ui["asarSHA256"]
proof_path = dev29 / "DEV29-upgrade-E/new-configuration-proof.json"
proof = load(proof_path)
assert retry_ui["steps"][0]["details"] == proof and retry_ui["exits"][0]["exit"]["code"] == 0
assert new_ui["steps"][2]["state"] == "observed-fail"
assert "确认稿须包含可判验收条件" in new_ui["steps"][2]["message"]

old_seed = old_ui["steps"][0]["details"]["seed"]
fault_seed = new_ui["steps"][0]["details"]["seed"]
new_seed = new_ui["steps"][1]["details"]["packages"]
restart = new_ui["steps"][3]["details"]
assert old_seed == fault_seed
assert old_seed["team"]["id"] == new_seed["team"]["id"]
assert [old_seed["team"]["number"], new_seed["team"]["number"]] == [1, 2]
for old_role, new_role in zip(sorted(old_seed["roles"], key=lambda x: x["id"]),
                             sorted(new_seed["roles"], key=lambda x: x["id"])):
    assert old_role["id"] == new_role["id"]
    assert [old_role["number"], new_role["number"]] == [1, 2]
    assert old_role["digest"] != new_role["digest"]
assert len(old_seed["roles"]) == len(new_seed["roles"]) == 6
assert len(old_seed["methods"]) == 0
assert len(new_seed["methods"]) == 27
assert restart["seed"] == new_seed
assert restart["member"]["revision"]["id"] == proof["memberRevisionId"]
assert restart["member"]["revision"]["digest"] == proof["memberConfigDigest"]
assert restart["member"]["id"] == proof["memberId"]
assert restart["member"]["sourceVersion"] == 2
assert restart["frozen"] == proof["oldFrozen"]
assert proof["preflightState"] == "rejected"
assert proof["counts"]["bot_work_runs"] == proof["counts"]["capability_runs"] == 1
assert proof["counts"]["app_secrets"] == proof["counts"]["ai_providers"] == 0

source_methods = json.loads(archive_bytes["new"][asset_paths[3]])["methods"]
registered_methods = {m["name"]: m for m in new_seed["methods"]}
assert set(registered_methods) == {m["key"] for m in source_methods}
method_bytes = 0
for method in source_methods:
    key = method["key"]
    expected = method["files"]
    prefix = f"resources/bot-methods/{key}/"
    names = {path.removeprefix(prefix) for path in archive_bytes["new"] if path.startswith(prefix)}
    assert names == set(expected)
    for name, sha256 in expected.items():
        assert data_sha(archive_bytes["new"][prefix + name]) == sha256
        assert sha(current_source / (prefix + name)) == sha256
    digest_data = json.dumps(expected, sort_keys=True, separators=(",", ":")).encode()
    assert data_sha(digest_data) == method["packageDigest"]
    actual = registered_methods[key]
    assert Path(actual["path"]).parent.name == method["packageDigest"]
    assert actual["version"] == method["version"] == "1.0.0"
    assert actual["present"] == 1 and actual["validity"] == "valid"
    method_bytes += len(names)
assert method_bytes == 107

current_pack = load(current / "package-verification.json")
asar = Path(current_pack["appPath"]) / "Contents/Resources/app.asar"
assert sha(asar) == current_pack["asarSha256"]
other_manifests = [
    evidence / "M17-M18_DEV06_20261207/DEV06-final-source-manifest.json",
    evidence / "M17-M18_DEV07_20261207/retest/DEV07-fixes-source-manifest.json",
    evidence / "M17-M18_DEV28_20261208/DEV28a-source-manifest.json",
]
other_matrix = {}
for path in other_manifests:
    overlay = {e["path"]: e["sha256"] for e in load(path)["overlay"]}
    other_matrix[path.name] = {"sha256": sha(path), "assets": {p: overlay.get(p) for p in asset_paths}}
    assert overlay[asset_paths[3]] == current_assets[asset_paths[3]]
    assert overlay[asset_paths[0]] == current_assets[asset_paths[0]]

dev39_path = evidence / "M17-M18_DEV39_20261208/installed-distribution-audit.json"
dev39 = load(dev39_path)
matrix = m18 / "技研/D41-E_六岗配置候选/README.md"
assert dev39["approvedMatrixSha256"] == sha(matrix)
method_index = {m["key"]: m for m in source_methods}
assert set(method_index) == {m["key"] for m in dev39["methods"]}
for audited in dev39["methods"]:
    method = method_index[audited["key"]]
    assert all(audited[k] == method[k] for k in ("version", "packageDigest", "files"))
    assert audited["registryId"] == registered_methods[audited["key"]]["id"]
assert dev39["team"]["id"] == new_seed["team"]["id"]
assert {r["id"] for r in dev39["roles"]} == {r["id"] for r in new_seed["roles"]}

dev79_path = evidence / "M17-M18_DEV79_20261208/evidence/A009-actual-explicit-upgrade.json"
dev79 = load(dev79_path)
assert dev79["author2"]["id"] != proof["memberId"]
assert dev79["templateId"] != restart["member"]["templateId"]

print(json.dumps({
    "scope": "Read frozen and archived data only. No product or GUI execution.",
    "frozenContract": {
        "first": {"line": first_line, "sha256": sha(first_contract)},
        "approved": {"line": line, "sha256": sha(old_contract)},
        "current": {"line": original_case(current_contract, "M18-B068")[0],
                    "sha256": sha(current_contract)},
        "bodyIdenticalApprovedAndCurrent": True,
        "approvalBaselineSha256": sha(baseline_path),
    },
    "checkedArchiveHashIndex": {relative: indexed[relative]["sha256"] for relative in relative_files},
    "verifiedArchiveEntryCounts": {tag: len(values) for tag, values in archive_bytes.items()},
    "sameReviewedRoleTextFiles": len(old_manifest["approvedAssets"]),
    "archivedAssetHashes": archive_asset_hashes,
    "additionalManifestComparison": other_matrix,
    "latestPackage": {"commit": current_pack["commit"], "receiptSha256": sha(current / "package-verification.json"),
                      "asar": str(asar), "actualAsarSha256": current_pack["asarSha256"],
                      "exactDev29SourceAssets": current_assets},
    "actualOfficialSeedDiscovery": {"oldAppAsar": old_ui["asarSHA256"], "newAppAsar": new_ui["asarSHA256"],
                                    "oldFaultAppAsar": fault_ui["asarSHA256"],
                                    "stableRoleIds": [role["id"] for role in old_seed["roles"]],
                                    "oldTeam": old_seed["team"], "newTeam": new_seed["team"],
                                    "roleSeedVersions": [1, 2], "installedCompletePackages": [0, 27],
                                    "newPackageVersions": ["1.0.0"], "verifiedMethodFiles": method_bytes},
    "independentDev39ReviewedV2Scope": {
        "approvedMatrixSha256": dev39["approvedMatrixSha256"],
        "recordSha256": sha(dev39_path),
        "matchedExactMethodKeysVersionsPackageAndFileDigests": len(dev39["methods"]),
        "matchedStableRoleIds": len(dev39["roles"]),
        "sameTeamId": dev39["team"]["id"],
    },
    "exactConfigurationReadback": proof,
    "differentDev79TemplateAndMember": {"templateId": dev79["templateId"], "memberId": dev79["author2"]["id"],
                                          "sha256": sha(dev79_path)},
}, ensure_ascii=False, indent=2))
