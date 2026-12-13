"""从 A2.0 逐项执行账核算统计，核对 M17、M18 两份用例，不改判定。"""
import argparse
from collections import Counter
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parent
LEDGER = ROOT / "执行与缺陷记录.md"
M18 = ROOT.parents[1] / "M18_Bots数字员工" / "验收"
EXPECTED = {
    "M17": [f"M17-A{i:03}" for i in range(1, 109)],
    "M18": [f"M18-B{i:03}" for i in range(1, 81) if i != 59],
}
PASS = "通过（原基线）"
STATUSES = (PASS, "部分", "失败", "阻塞", "未执行", "待核验", "跳过")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def check_cases(section, m17, m18):
    results = {}
    for line in section.splitlines():
        if not line.startswith("| M"):
            continue
        fields = line.split(" | ")
        key = fields[0].split()[1]
        check(key not in results and len(fields) >= 6, f"{key} 重复或缺列")
        check(fields[2] in STATUSES, f"{key} 不能识别的状态 {fields[2]}")
        results[key] = (fields[1], fields[2])
    expected = EXPECTED["M17"] + EXPECTED["M18"]
    check(set(results) == set(expected), f"账中编号差异 {set(results) ^ set(expected)}")

    views = []
    for line in m17.splitlines():
        if line.startswith("| M17-A"):
            fields = line.split(" | ")
            views.append((fields[0].split()[1], fields[2], fields[-2]))
    for block in re.split(r"^#### (?=M18-B)", m18, flags=re.M)[1:]:
        key = block.split()[0]
        level = re.findall(r"\*\*(?:验收层级(?:／旧用例)?|层级／前置)：\*\* ([UIES/]+)；", block)
        state = re.findall(r"\*\*状态：\*\* ([^。]+)。", block)
        check(len(level) == len(state) == 1, f"{key} 层级或状态字段不唯一")
        views.append((key, level[0], state[0]))
    check(Counter(v[0] for v in views) == Counter(expected), "原始用例编号重复、缺失或超出范围")
    for key, level, state in views:
        check(results[key] == (level, state), f"{key} 层级或状态不一致，请先核实证据")
    return results


def reconcile(source, m17, m18):
    begin, end = "<!-- FORMAL-A2-RESULTS-BEGIN -->", "<!-- FORMAL-A2-RESULTS-END -->"
    check(source.count(begin) == source.count(end) == 1, "联合账边界不唯一")
    before, rest = source.split(begin)
    section, after = rest.split(end)
    rows = check_cases(section, m17, m18)
    totals = []
    for name, ids in [("整体", list(rows)), *EXPECTED.items()]:
        counts = Counter(rows[key][1] for key in ids)
        summary = "；".join(f"{state} {counts[state]}" for state in STATUSES if counts[state])
        totals.append(("联合" if name == "整体" else "") + "统计：" + summary + "。")
        print(f"{name}  {counts[PASS]}/{len(ids)}  {counts[PASS] / len(ids):.1%}")
    pattern = r"^(?:联合)?统计：[^\n]+$"
    previous = re.findall(pattern, section, flags=re.M)
    check(len(previous) == 3 and previous[0].startswith("联合") and
          all(line.startswith("统计") for line in previous[1:]) and
          section.index("### M17 正式") < section.index("### M18 正式"), "统计行顺序异常")
    updated = iter(totals)
    section = re.sub(pattern, lambda _: next(updated), section, flags=re.M)
    return before + begin + section + end + after


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true", help="仅更新三行统计")
    mode.add_argument("--check", action="store_true", help="只读核对（默认）")
    args = parser.parse_args()
    original = LEDGER.read_text(encoding="utf-8")
    current = reconcile(original, *(p.joinpath("测试用例.md").read_text(encoding="utf-8") for p in (ROOT, M18)))
    if original != current:
        if not args.write:
            raise SystemExit("统计与逐项执行账不一致，使用 --write 更新汇总")
        check(original == LEDGER.read_text(encoding="utf-8"), "执行账已变化，请重新核对")
        LEDGER.write_text(current, encoding="utf-8")
