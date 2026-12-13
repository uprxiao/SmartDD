from copy import deepcopy
from datetime import datetime, timezone
from getpass import getpass
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler
import json
import re


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def encode(body):
    return json.dumps(body, ensure_ascii=False, separators=(',', ':')).encode('utf8')


model = 'claude-opus-5-5'
payload = {
    'model': model, 'max_tokens': 256, 'stream': True,
    'thinking': {'type': 'adaptive'}, 'output_config': {'effort': 'high'},
    'system': 'Public synthetic transport test. The declared toy tools have no execution backend.',
    'messages': [{'role': 'user', 'content': 'Reply with READY only. Do not call tools.'}],
    'tools': [{
        'name': f'toy_echo_{index:02d}', 'description': 'An imaginary echo tool for this public synthetic size test.',
        'input_schema': {'type': 'object', 'properties': {'sample': {'type': 'string'}},
                         'required': ['sample'], 'additionalProperties': False},
    } for index in range(28)],
}
small = encode(payload)
large_size = 66895
pad = small + b' ' * (large_size - len(small))
assert json.loads(pad) == json.loads(small)


def size_adjusted(total):
    example = deepcopy(payload)
    count = len(example['tools'])
    quotient, remainder = divmod(total - len(small), count)
    for index, tool in enumerate(example['tools']):
        n = quotient + int(index < remainder)
        tool['description'] += (' Artificial placeholder for transport testing.' * (n // 44 + 2))[:n]
    data = encode(example)
    assert len(data) == total
    return data


controls = (
    ('small-baseline', small),
    ('same-small-json-with-whitespace', pad),
    ('large-synthetic-tool-descriptions-under-64k', size_adjusted(64000)),
    ('large-synthetic-tool-descriptions-over-64k', size_adjusted(large_size)),
)
print(json.dumps({'cases': [(tag, len(body)) for tag, body in controls], 'source': 'new public synthetic data only'}))
key = getpass('Authorized synthetic model test credential: ')
assert re.fullmatch(r'sk-[A-Za-z0-9_-]{20,160}', key)
client = build_opener(ProxyHandler({}), NoRedirect())
results = []
for label, body in controls:
    result = {
        'case': label, 'wireBytes': len(body), 'wireSha256': sha256(body).hexdigest(),
        'canonicalJsonSha256': sha256(encode(json.loads(body))).hexdigest(),
        'startedAt': datetime.now(timezone.utc).isoformat(),
    }
    try:
        send = Request('https://authorized-relay.invalid/v1/messages', data=body, method='POST',
                       headers={'x-api-key': key, 'content-type': 'application/json',
                                'anthropic-version': '2023-06-01', 'anthropic-beta': 'effort-2025-11-24'})
        try:
            response = client.open(send, timeout=26)
        except HTTPError as error:
            response = error
        with response:
            result['httpStatus'] = response.code
            if response.code == 200:
                result.update(terminal=False, toolProposed=False, errorEvent=False)
                consumed = 0
                for line in response:
                    consumed += len(line)
                    if consumed > 164000:
                        result['responseLimitReached'] = True
                        break
                    if not line.startswith(b'data:'):
                        continue
                    try:
                        frame = json.loads(line[5:])
                    except ValueError:
                        continue
                    kind = frame.get('type')
                    if kind == 'message_start':
                        result['modelMatches'] = frame.get('message', {}).get('model') == model
                    if kind == 'content_block_start' and frame.get('content_block', {}).get('type') == 'tool_use':
                        result['toolProposed'] = True
                    if kind == 'error':
                        result['errorEvent'] = True
                    if kind == 'message_stop':
                        result['terminal'] = True
                        break
            else:
                text = response.read(32768).decode('utf8', 'replace').lower()
                known = ['validationexception', 'bedrock', 'malformed input', 'size', 'payload',
                         'too large', 'too long', 'quota', 'rate limit', 'output_config', 'thinking']
                result['knownErrorTerms'] = [term for term in known if term in text]
    except (URLError, TimeoutError, OSError, ValueError) as error:
        result['connectionError'] = type(error).__name__
    result['endedAt'] = datetime.now(timezone.utc).isoformat()
    results.append(result)
    print(json.dumps(result), flush=True)
    Path(__file__).with_name('results.json').write_text(json.dumps({
        'source': 'new public synthetic data only', 'toolsExecuted': 0, 'results': results,
    }, indent=2) + '\n')
    if result.get('httpStatus') in (401, 403, 429):
        break
del key
