"""本地 AI 解读接口：把 engine.run 包成一个很薄的 HTTP 服务，给网页调用。

用法：python3 ai/runtime/server.py            （或 npm run ai）
     NAIWA_PORT=8788 NAIWA_MODEL=naiwa-v4-dpo2:1.7b python3 ai/runtime/server.py

只监听 127.0.0.1；网页通过 Vite 的 /api 代理访问（见 vite.config.js），不需要 CORS。
依赖：本机 Ollama（localhost:11434）里已导入模型，见 ai/train/import_to_ollama.sh。

GET  /api/health   → {ok, model, ollama}：Ollama 能连上、模型已导入时 ok 为 true
POST /api/reading  → 请求 {spread_id, cards: [{card_id, orientation, position_id}], question, lang}
                     返回 {output, action, latency_s, model}
"""
import json
import os
import sys
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(__file__))
from engine import DEFAULT_MODEL, OLLAMA, knowledge, run  # noqa: E402

PORT = int(os.environ.get('NAIWA_PORT', '8788'))
MODEL = os.environ.get('NAIWA_MODEL', DEFAULT_MODEL)
TAGS = OLLAMA.replace('/api/chat', '/api/tags')
MAX_BODY = 16 * 1024


def health():
    try:
        with urllib.request.urlopen(TAGS, timeout=2) as r:
            names = {m.get('name') for m in json.load(r).get('models', [])}
    except Exception:
        return {'ok': False, 'model': MODEL, 'ollama': False}
    return {'ok': MODEL in names, 'model': MODEL, 'ollama': True}


def validate(inp):
    """只收网页需要的字段，挡掉不认识的牌阵、牌和位置"""
    K = knowledge()
    sid = inp.get('spread_id')
    if sid not in K.spreads:
        raise ValueError('unknown spread')
    positions = {p['id'] for p in K.spreads[sid]['positions']}
    cards = inp.get('cards')
    if not isinstance(cards, list) or not 1 <= len(cards) <= len(positions):
        raise ValueError('bad cards')
    out = []
    for c in cards:
        if c.get('position_id') not in positions or c.get('orientation') not in ('upright', 'reversed'):
            raise ValueError('bad card')
        K.card_context(c['card_id'], c['orientation'], 'zh')   # 牌不存在时会抛错
        out.append({'card_id': c['card_id'], 'orientation': c['orientation'], 'position_id': c['position_id']})
    q = inp.get('question') or ''
    if not isinstance(q, str):
        raise ValueError('bad question')
    lang = inp.get('lang') if inp.get('lang') in ('zh', 'en') else 'zh'
    return {'spread_id': sid, 'cards': out, 'question': q[:200]}, lang


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/health':
            return self._send(200, health())
        self._send(404, {'error': 'not found'})

    def do_POST(self):
        if self.path != '/api/reading':
            return self._send(404, {'error': 'not found'})
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MAX_BODY:
            return self._send(413, {'error': 'bad body size'})
        try:
            inp, lang = validate(json.loads(self.rfile.read(n)))
        except Exception as e:
            return self._send(400, {'error': str(e) or 'bad request'})
        try:
            tr = run(inp, model=MODEL, lang=lang)
        except Exception as e:
            return self._send(502, {'error': f'generation failed: {e}'})
        self._send(200, {'output': tr['output'], 'action': tr['action'], 'latency_s': tr['latency_s'], 'model': MODEL})

    def log_message(self, fmt, *args):
        sys.stderr.write('[naiwa-ai] ' + (fmt % args) + '\n')


def main():
    h = health()
    if not h['ollama']:
        print(f'提醒：连不上 Ollama（{TAGS}），网页会退回静态牌义。先启动 ollama serve。')
    elif not h['ok']:
        print(f'提醒：Ollama 里没有模型 {MODEL}，先用 ai/train/import_to_ollama.sh 导入，或设 NAIWA_MODEL。')
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    print(f'奶蛙 AI 接口：http://127.0.0.1:{PORT}/api/health  · 模型 {MODEL}')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
