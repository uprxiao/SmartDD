"""Offline check of a single isolated Work. Input is JSON on stdin with
events in task_id, seq order and original page replies keyed by receiptId.
Raw inputs stay local. Output contains counts and digests only.
"""
import base64
import hashlib
import json
import sys
from collections import Counter

def verify(events):
    if not __debug__:
        raise RuntimeError('Assertions required')
    sha = lambda b: hashlib.sha256(b).hexdigest()
    contexts = {}
    full = {}
    reads = {}
    seen = set()
    settled = set()
    offsets = {}
    metrics = Counter()
    effects = []

    def digest(a):
        return sha(json.dumps(a, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode())

    def same(a, b, keys):
        assert all((a.get(k) == b.get(k) for k in keys)), keys
    identity = 'taskId runId bindingId generation nativeSessionId turnId nativeTurnId'.split()

    def readset(ctx, refs, optional):
        out = []
        for f in refs:
            e = reads.get((ctx, f['ref']))
            if not e:
                assert optional
                continue
            assert e['inputDigest'] == f['digest'] and e['mime'] == f['mime']
            item = dict(ref=f['ref'], digest=f['digest'], receiptId=e['receiptId'], mode=e['mode'])
            if e['source'] == 'input-reuse':
                assert not f.get('fullReadRequired')
                item['priorActualReadReceiptId'] = e['priorActualReadReceiptId']
            out.append(item)
        return out
    for e in events:
        src = e['source']
        key = e['receiptId']
        assert key and key not in seen
        seen.add(key)
        if src == 'current-read':
            contexts[key] = e
            continue
        if src not in ('input-read', 'input-reuse', 'before-effect'):
            continue
        ctx = e['contextReceiptId']
        c = contexts[ctx]
        assert ctx not in settled
        same(c, e, identity)
        assert all((e[k] is not None for k in identity))
        if src == 'before-effect':
            same(c, e, ['contractDigest', 'roleBundleDigest', 'contractRef'])
            settled.add(ctx)
            for option in [False, True]:
                if option and (not c.get('optionalInputs')):
                    continue
                out = readset(ctx, c['optionalInputs' if option else 'requiredInputs'], option)
                assert digest(out) == e['optionalInputReceiptDigest' if option else 'inputReceiptDigest']
                reused = sum((q['mode'] == 'verified-same-binding-reuse' for q in out))
                assert reused == e['optionalReusedCount' if option else 'reusedCount']
                assert len(out) - reused == e['optionalFullReadCount' if option else 'fullReadCount']
                if not option:
                    metrics['requiredReads'] += len(out)
                    metrics['requiredReuses'] += reused
                    effects.append(dict(action=e['action'], digest=digest(out), count=len(out), reused=reused))
            continue
        pair = (ctx, e['inputRef'])
        if src == 'input-read':
            n = e['offset'] + e['bytes']
            assert n <= e['totalBytes']
            assert e['offset'] <= offsets.get(pair, 0)
            offsets[pair] = max(n, offsets.get(pair, 0))
            metrics['deliveredBytes'] += e['bytes']
            metrics['pagedReads'] += int(e['offset'] > 0)
            if not e['complete']:
                continue
            assert n == e['totalBytes'] and e['mode'] == 'full-read'
            full[key] = e
        else:
            prior = full[e['priorActualReadReceiptId']]
            metrics['reuseReceipts'] += 1
            same(e, prior, identity + ['inputRef', 'inputDigest', 'mime', 'totalBytes'])
            same(c, contexts[prior['contextReceiptId']], ['roleBundleDigest', 'contractDigest', 'capabilityProofDigest'])
            assert e['mode'] == 'verified-same-binding-reuse' and e['deliveredBytes'] == 0
        reads[pair] = e
    return dict(metrics=metrics, effects=effects)

def check_pages(events, replies):
    if not __debug__:
        raise RuntimeError('Requires assertions')
    parts = {}
    stats = Counter()
    seen = set()
    for row in events:
        if row['source'] != 'input-read':
            continue
        receipt = row['receiptId']
        assert receipt not in seen
        seen.add(receipt)
        page = replies[receipt]
        for name in ('receiptId', 'contextReceiptId', 'mime', 'totalBytes', 'offset', 'mode'):
            assert page[name] == row[name], name
        assert page['digest'] == row['inputDigest'] and page['ref'] == row['inputRef']
        raw = base64.b64decode(page['base64'], validate=True)
        assert len(raw) == row['bytes']
        key = (row['contextReceiptId'], page['ref'], page['digest'])
        if page['offset'] == 0:
            parts[key] = bytearray()
        block = parts[key]
        assert len(block) == page['offset']
        block.extend(raw)
        stats['pages'] += 1
        stats['bytes'] += len(raw)
        if not row['complete']:
            assert page['nextOffset'] == len(block) < row['totalBytes']
            continue
        assert page['nextOffset'] is None and len(block) == row['totalBytes']
        assert hashlib.sha256(block).hexdigest() == page['digest']
        stats['full'] += 1
        stats['multiPageFull'] += int(page['offset'] > 0)
        del parts[key]
    assert seen == set(replies)
    stats['incompleteGroups'] = len(parts)
    return stats
if __name__ == '__main__':
    data = json.load(sys.stdin)
    audit = verify(data['events'])
    audit['pages'] = check_pages(data['events'], data['replies'])
    assert audit['effects'] and audit['pages']['full'] > 0
    assert audit['pages']['bytes'] == audit['metrics']['deliveredBytes']
    print(json.dumps(audit, ensure_ascii=False, indent=2))
