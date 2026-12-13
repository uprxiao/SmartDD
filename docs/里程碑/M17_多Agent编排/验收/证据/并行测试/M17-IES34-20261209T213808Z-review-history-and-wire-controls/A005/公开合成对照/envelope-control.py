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
payload.update(
    max_tokens=128000,
    thinking={'type': 'adaptive', 'display': 'updates'},
    context_management={'edits': [{'type': 'clear_thinking_20251015', 'keep': 'all'}]},
    metadata={'user_id': '{"user_id":"public-test-user","account_uuid":"","session_id":"public-test-session"}'},
    system=[
        {'type': 'text', 'text': 'An independently authored public test role.'},
        {'type': 'text', 'text': 'No real tool or project exists.', 'cache_control': {'type': 'ephemeral'}},
        {'type': 'text', 'text': ('All of this text is harmless synthetic padding. ' * 240)
         + 'Reply with READY only.', 'cache_control': {'type': 'ephemeral'}},
    ])
payload['messages'].append({'role': 'system', 'content': [{
    'type': 'text', 'text': 'Fabricated runtime note for a protocol check. Do not call any declared toy tool.',
    'cache_control': {'type': 'ephemeral'},
}]})
for tool in payload['tools']:
    tool['description'] += ' Synthetic padded help text for the toy connector.' * 33
without_note = deepcopy(payload)
without_note['messages'].pop()
duplicate = deepcopy(payload)
duplicate['messages'][1]['output_config'] = {'effort': 'high'}
controls = (
    ('synthetic-native-options-and-inline-note', encode(payload)),
    ('same-options-without-inline-note', encode(without_note)),
    ('same-inline-note-with-redundant-effort', encode(duplicate)),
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
                                'anthropic-version': '2023-06-01', 'anthropic-beta': ','.join([
                                   'claude-code-20250219', 'interleaved-thinking-2025-05-14',
                                   'context-management-2025-06-27', 'per-turn-control-2026-07-01',
                                   'mid-conversation-tool-changes-2026-07-01', 'thinking-token-count-2026-05-13',
                                   'effort-2025-11-24', 'thinking-display-updates-2026-08-18',
                               ])})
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
                         'messages.1.output_config', 'extra inputs', 'too large', 'too long', 'quota', 'rate limit', 'output_config', 'thinking']
                result['knownErrorTerms'] = [term for term in known if term in text]
    except (URLError, TimeoutError, OSError, ValueError) as error:
        result['connectionError'] = type(error).__name__
    result['endedAt'] = datetime.now(timezone.utc).isoformat()
    results.append(result)
    print(json.dumps(result), flush=True)
    Path(__file__).with_name('envelope-results.json').write_text(json.dumps({
        'source': 'new public synthetic data only', 'toolsExecuted': 0, 'results': results,
    }, indent=2) + '\n')
    if result.get('httpStatus') in (401, 403, 429):
        break
del key
