"""MkDocs 钩子：把每页的 Markdown 原文（base64）嵌入 HTML。

用途：供前端「复制为 Markdown」「发给 AI」按钮使用。
前端脚本见 docs/javascripts/lm-tools.js，通过 #lm-md-source[data-md] 读取。
"""

import base64


def on_page_markdown(markdown, page, **kwargs):
    """保存当前页的 Markdown 原文。"""
    page._lm_md_b64 = base64.b64encode(markdown.encode("utf-8")).decode("ascii")
    return markdown


def on_page_content(html, page, **kwargs):
    """在正文末尾追加隐藏的原文载体。"""
    b64 = getattr(page, "_lm_md_b64", "")
    if not b64:
        return html
    return html + f'<div id="lm-md-source" data-md="{b64}" hidden></div>'
