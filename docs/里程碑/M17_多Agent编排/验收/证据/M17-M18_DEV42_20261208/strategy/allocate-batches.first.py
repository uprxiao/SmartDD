from pathlib import Path
import argparse
from collections import Counter
import hashlib
import json
import re


def ids(prefix, nums):
    return {f'{prefix}{n:03d}' for n in nums}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ledger', type=Path)
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    raw = args.ledger.read_bytes()
    s = raw.decode().split('<!-- FORMAL-A2-RESULTS-BEGIN -->', 1)[1].split('<!-- FORMAL-A2-RESULTS-END -->', 1)[0]
    rows = {}
    for line in s.splitlines():
        m = re.match(r'^\| (M(?:17-A|18-B)\d{3}) [^|]+\| ([UIES/]+) \| ([^|]+?) \|', line)
        if m:
            case, layers, status = m.groups()
            assert case not in rows, case
            rows[case] = (layers, status)
    assert set(rows) == ids('M17-A', range(1, 109)) | ids('M18-B', [*range(1, 59), *range(60, 81)])
    passed = {case for case, (_, status) in rows.items() if status == '通过（原基线）'}
    left = set(rows) - passed
    a, b = 'M17-A', 'M18-B'
    groups = [
        ('1-existing-history', '已完成的真实 Work 离线回看', ids(a, [80]) | ids(b, [27, 29, 38]),
         '复用当前已交付原隔离 Work 和包，检查原任务、实际版本、独审与交付历史。只读服务和真实页面分账。没有原长会话或原生选择回执则保留缺项。'),
        ('2-config-ui', '模板、实例、真实配置与旧入口', ids(a, [7, 8, 9, 10, 76, *range(79, 84)]) | ids(b, [*range(1, 20), *range(31, 37), *range(63, 69)]),
         '一次新装和一次原有隔离实例即可批量查本机目录、团队、版本、配置、导航。B003/B010 的实际草稿 I 已证，只补原界面正向；原 native 选择无合法回执则集中本人步骤。不外发额外目录、正文或凭据。'),
        ('3-doc-business', '普通问答、简短文档、成员接力与记忆', ids(a, [1, 2, 4, 5, 6, 78]) | ids(b, [20, 21, 22, 25, 26, 28, 30, 37, 39, 40, *range(47, 54), 79]),
         '用明确批准的纯合成文档、小规模真实工作与独立历史检验正向业务及记忆。前置相同才复用；不以文档替代官方软件/独立代码审核或真实长历史。当前已证部分不重发；新增只限尚缺场景。'),
        ('4-lifecycle', '宿主门禁、排队、预算、取消与恢复', ids(a, [*range(11, 18), 22, 24, 25, 32, 34, 35, 36, 38, 40, 42, 45, 46, 47, *range(48, 70)]) | ids(b, [23, 24, *range(41, 47)]),
         '按相同前置组合独立正负夹具；真实受理、物理资源、E/S 分开取证。不同失败窗口独立身份，不重发未知，不把故障注入或受控供应商当未修改真实环境。'),
        ('5-native-context', '真实供应商资格、上下文、来源与权限', ids(a, [*range(70, 76), *range(88, 96), *range(103, 109)]) | ids(b, [60, 61, 62, 70, 71, 72, 74, 80]),
         '同 Driver/Profile/offering/effort/host 哈希可复用已有真实资格，变动才重新核。仅核已获准安全输入与只读/强制权限判据，真实原生系统、安全或数据前置缺失保留缺项。本人登录/可信前台操作放最后，不以已有替身替代。'),
    ]
    used = set()
    output = []
    for key, title, intended, action in groups:
        assert not intended & used, (key, sorted(intended & used))
        assert intended <= set(rows), (key, sorted(intended - set(rows)))
        used |= intended
        members = sorted(intended & left)
        output.append(dict(batch=key, title=title, primaryPendingCaseIds=members, executionBoundary=action))
    members = sorted(left - used)
    output.append(dict(batch='6-professional-contract', title='官方专业研发、独立 QA 与工作类型原合同', primaryPendingCaseIds=members, executionBoundary='按原 F1/F2/F7 和官方六岗专业前置分别核验。已有纯文档证据仅用于相同判据；不改变原验收、未经允许不外发真实内部角色/方法、不给任何未获准原生工具或实际安全能力；已明确阻塞的原任务不改写重试。'))
    coverage = [i for g in output for i in g['primaryPendingCaseIds']]
    assert len(coverage) == len(set(coverage)) == len(left) and set(coverage) == left
    data = dict(ledgerSha256=hashlib.sha256(raw).hexdigest(), validContractCount=len(rows), wholePassAtPlanning=len(passed), pendingAtPlanning=len(left), pendingWithRequiredLayer=dict(Counter(l for c in left for l in rows[c][0].split('/'))), batches=output,
                alreadyPassedCaseIds=sorted(passed), closeFirstCandidates=[c for c in ['M18-B038','M18-B029','M18-B003','M18-B010','M18-B006','M18-B007'] if c in left],
                planningOnly='本文件只分派主要缺项，按原唯一执行账实时核定；不是第二份结果账。多场景证据可引用，整例通过数只取唯一联合账。')
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    for g in output:
        print(g['batch'], len(g['primaryPendingCaseIds']), g['title'])
    print('exact allocation:',len(rows),'contracts,',len(passed),'baseline whole,',len(left),'pending; no duplicate or missing')

if __name__ == '__main__':
    main()
