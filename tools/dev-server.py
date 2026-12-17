#!/usr/bin/env python3
"""
足迹打卡 · 开发服务器

为什么不用 python -m http.server？
    部分 Windows 机器的注册表把 .js 映射成 text/plain，
    导致浏览器拒绝加载 ES 模块，页面打开后点击无反应。
    本脚本强制返回正确的 Content-Type，并禁用缓存（改代码刷新即可见）。

用法：
    python tools/dev-server.py [端口]     # 默认 8000
然后浏览器打开 http://localhost:8000
"""
import os
import sys
from functools import partial
from http.server import HTTPServer, SimpleHTTPRequestHandler

MIME_OVERRIDES = {
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.wasm': 'application/wasm',
}


class DevHandler(SimpleHTTPRequestHandler):
    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        if ext in MIME_OVERRIDES:
            return MIME_OVERRIDES[ext]
        return super().guess_type(path)

    def end_headers(self):
        # 开发期禁缓存：改完代码刷新页面即可，无需 Ctrl+F5
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    print(f'足迹打卡开发服务器')
    print(f'  地址: http://localhost:{port}')
    print(f'  目录: {root}')
    print(f'  停止: Ctrl+C')
    httpd = HTTPServer(('', port), partial(DevHandler, directory=root))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n已停止')


if __name__ == '__main__':
    main()
