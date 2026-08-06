# -*- coding: utf-8 -*-
"""FilmFlow 项目计划书 — 面向市场的商业计划（PPTX）。"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
import os

BG = RGBColor(0x0B, 0x0E, 0x14)
BG_CARD = RGBColor(0x14, 0x18, 0x22)
ACCENT = RGBColor(0xE8, 0xA8, 0x4A)
ACCENT2 = RGBColor(0x4A, 0xB8, 0xC8)
WHITE = RGBColor(0xF5, 0xF2, 0xEB)
MUTED = RGBColor(0x9A, 0xA3, 0xB2)
DIM = RGBColor(0x6B, 0x73, 0x82)

W, H = Inches(13.333), Inches(7.5)
MARGIN = Inches(0.55)
TOTAL = 13


def set_run(run, size=18, bold=False, color=WHITE, font="Microsoft YaHei"):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = font
    rPr = run._r.get_or_add_rPr()
    ea = rPr.find("{http://schemas.openxmlformats.org/drawingml/2006/main}ea")
    if ea is None:
        from lxml import etree
        ea = etree.SubElement(
            rPr, "{http://schemas.openxmlformats.org/drawingml/2006/main}ea"
        )
    ea.set("typeface", font)


def add_bg(slide, color=BG):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, H)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    spTree = slide.shapes._spTree
    sp = shape._element
    spTree.remove(sp)
    spTree.insert(2, sp)


def add_rect(slide, left, top, width, height, fill=BG_CARD):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    shape.line.fill.background()
    shape.adjustments[0] = 0.06
    return shape


def add_bar(slide, left, top, width, height, color=ACCENT):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_text(slide, left, top, width, height, text, size=18, bold=False, color=WHITE, align=PP_ALIGN.LEFT):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    set_run(run, size=size, bold=bold, color=color)
    return box


def add_paras(slide, left, top, width, height, lines, size=13, color=MUTED, spacing=6):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(lines):
        if isinstance(item, tuple):
            text, opts = item
        else:
            text, opts = item, {}
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = opts.get("align", PP_ALIGN.LEFT)
        p.space_after = Pt(opts.get("spacing", spacing))
        run = p.add_run()
        run.text = text
        set_run(
            run,
            size=opts.get("size", size),
            bold=opts.get("bold", False),
            color=opts.get("color", color),
        )
    return box


def footer(slide, page):
    add_text(slide, MARGIN, Inches(7.1), Inches(8), Inches(0.28), "FilmFlow · 项目计划书 · 机密", size=10, color=DIM)
    add_text(slide, Inches(11.6), Inches(7.1), Inches(1.2), Inches(0.28), f"{page}/{TOTAL}", size=10, color=DIM, align=PP_ALIGN.RIGHT)


def title_block(slide, section, title, subtitle=None):
    add_bar(slide, MARGIN, Inches(0.38), Inches(0.32), Inches(0.07), ACCENT)
    add_text(slide, Inches(1.0), Inches(0.28), Inches(11), Inches(0.28), section, size=11, bold=True, color=ACCENT)
    add_text(slide, MARGIN, Inches(0.58), Inches(12), Inches(0.45), title, size=24, bold=True, color=WHITE)
    if subtitle:
        add_text(slide, MARGIN, Inches(1.05), Inches(12), Inches(0.32), subtitle, size=12, color=MUTED)


def build():
    prs = Presentation()
    prs.slide_width = W
    prs.slide_height = H
    blank = prs.slide_layouts[6]

    # 1 Cover
    s = prs.slides.add_slide(blank)
    add_bg(s)
    add_bar(s, 0, 0, W, Inches(0.08), ACCENT)
    add_text(s, MARGIN, Inches(1.6), Inches(12), Inches(0.35), "商业计划书 / Business Plan", size=14, bold=True, color=ACCENT)
    add_text(s, MARGIN, Inches(2.2), Inches(12), Inches(0.7), "FilmFlow", size=48, bold=True, color=WHITE)
    add_text(s, MARGIN, Inches(2.95), Inches(12), Inches(0.45), "AI 漫剧全流程创作 Studio", size=22, color=ACCENT2)
    add_text(s, MARGIN, Inches(3.6), Inches(11), Inches(0.4), "从一句话到一部片 —— 面向漫剧 / 短剧创作者的导演可控工作台", size=15, color=MUTED)
    add_paras(
        s, MARGIN, Inches(4.5), Inches(11), Inches(1.5),
        [
            "赛道：AIGC · 数字文创 · AI 创作工具",
            "阶段：高保真产品原型已完成，进入真实生成闭环与商业化验证",
            "版本：v3.0 · 2026 年 7 月",
        ],
        size=13, color=DIM, spacing=6,
    )
    footer(s, 1)

    # 2 TOC
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "CONTENTS", "目录")
    toc = [
        ("01", "项目基本信息"),
        ("02", "项目概述"),
        ("03", "市场背景与机会"),
        ("04", "用户、竞品与差异化"),
        ("05", "产品与核心技术"),
        ("06", "商业模式与盈利"),
        ("07", "核心团队"),
        ("08", "发展规划"),
        ("09", "财务预期"),
        ("10", "风险与应对"),
        ("11", "附录"),
    ]
    for i, (num, name) in enumerate(toc):
        col, row = i // 6, i % 6
        x = MARGIN + col * Inches(6.3)
        y = Inches(1.55) + row * Inches(0.8)
        add_rect(s, x, y, Inches(5.9), Inches(0.65))
        add_text(s, x + Inches(0.25), y + Inches(0.15), Inches(0.8), Inches(0.4), num, size=15, bold=True, color=ACCENT)
        add_text(s, x + Inches(1.15), y + Inches(0.15), Inches(4.4), Inches(0.4), name, size=15, color=WHITE)
    footer(s, 2)

    # 3 基本信息
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "01  BASIC INFO", "项目基本信息")
    rows = [
        ("项目名称", "FilmFlow（AI 漫剧全流程创作 Studio）"),
        ("申请主体", "【请填写】团队 / 拟注册公司名称；成立时间：____；核心团队 2 人（产品研发兼运营，分工互补）"),
        ("项目阶段", "研发中（高保真原型已完成）→ 下一阶段：试运营与付费验证"),
        ("核心赛道", "AI 漫剧创作工具 · AIGC 内容生产链路 · 数字文创软件"),
        ("联系方式", "负责人：【姓名】  电话：【手机】  邮箱：【邮箱】  所在地：【城市】"),
    ]
    for i, (lab, val) in enumerate(rows):
        y = Inches(1.45) + i * Inches(1.0)
        add_rect(s, MARGIN, y, Inches(12.2), Inches(0.88))
        add_text(s, MARGIN + Inches(0.25), y + Inches(0.12), Inches(11.7), Inches(0.3), lab, size=12, bold=True, color=ACCENT)
        add_text(s, MARGIN + Inches(0.25), y + Inches(0.42), Inches(11.7), Inches(0.4), val, size=13, color=MUTED)
    footer(s, 3)

    # 4 概述
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "02  OVERVIEW", "项目概述", "面向创作者市场的产品定位")
    bullets = [
        ("行业痛点", "漫剧/短剧生产高度依赖多工具拼接：角色跨镜不一致、成片链路断裂、算力成本难控，中小创作者难持续产出精品系列。"),
        ("我们是谁", "FilmFlow 是 Agent 驱动的全流程创作工具：剧本 → 资产定妆 → 分镜可控生成 → 成片导出；聚合国内主流文生图 / 文生视频 API，用户充值积分按次消耗。"),
        ("怎么赚钱", "平台提供工作流工具；用户充值积分调用模型。我们按高于采购 API 的价格扣费，主要利润来自视频生成加价（见图 / 视频模型接入说明）。"),
        ("怎么不同", "不做黑盒一键玩具；主打资产锁定、导演精调与多模型可选、中立导出；同一工作台切换阿里 / 可灵 / 字节等能力。"),
        ("阶段目标", "12 个月内打通真实 API 与积分充值闭环，用种子创作者验证调用量与毛利，再扩展模型矩阵与多语言市场。"),
    ]
    for i, (h, b) in enumerate(bullets):
        y = Inches(1.45) + i * Inches(1.0)
        add_bar(s, MARGIN, y + Inches(0.15), Inches(0.08), Inches(0.55), ACCENT if i % 2 == 0 else ACCENT2)
        add_text(s, MARGIN + Inches(0.3), y, Inches(1.7), Inches(0.7), h, size=13, bold=True, color=WHITE)
        add_text(s, MARGIN + Inches(2.1), y, Inches(10.1), Inches(0.85), b, size=13, color=MUTED)
    footer(s, 4)

    # 5 市场背景
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "03  MARKET", "市场背景与机会")
    add_rect(s, MARGIN, Inches(1.45), Inches(6.0), Inches(5.2))
    add_text(s, MARGIN + Inches(0.25), Inches(1.65), Inches(5.5), Inches(0.35), "行业趋势", size=15, bold=True, color=ACCENT)
    add_paras(
        s, MARGIN + Inches(0.25), Inches(2.15), Inches(5.5), Inches(4.2),
        [
            "短剧 / 漫剧内容工业化加速，平台对稳定供给与竖屏规格要求明确。",
            "",
            "AIGC 工具从「单点文生视频」升级为「全链路生产工作台」，专业可控成为付费意愿分水岭。",
            "",
            "创作者与小工作室对角色一致性、多集复用、成本可见的需求被反复验证。",
            "",
            "政策与数字经济环境整体利好 AI 内容生产工具赛道，但不改变「产品要能卖」的市场逻辑。",
        ],
        size=12, color=MUTED, spacing=5,
    )
    add_rect(s, Inches(6.85), Inches(1.45), Inches(5.9), Inches(5.2))
    add_text(s, Inches(7.1), Inches(1.65), Inches(5.4), Inches(0.35), "真实痛点 → 产品回应", size=15, bold=True, color=ACCENT2)
    add_paras(
        s, Inches(7.1), Inches(2.15), Inches(5.4), Inches(4.2),
        [
            "① 跨镜 / 跨集「抽卡」返工",
            "→ 资产定妆锁定 + 分镜 @ 引用",
            "",
            "② 文图视频配音剪辑工具割裂",
            "→ 剧本→资产→分镜→成片一体",
            "",
            "③ 黑盒难改单镜、积分烧完才发现",
            "→ 镜头级重渲 + Draft 预览控成本",
        ],
        size=13, color=MUTED, spacing=5,
    )
    footer(s, 5)

    # 6 用户竞品
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "04  USERS & COMPETITION", "目标用户、竞品与差异化")
    add_rect(s, MARGIN, Inches(1.45), Inches(6.0), Inches(5.2))
    add_text(s, MARGIN + Inches(0.25), Inches(1.65), Inches(5.5), Inches(0.35), "目标用户", size=15, bold=True, color=ACCENT)
    add_paras(
        s, MARGIN + Inches(0.25), Inches(2.15), Inches(5.5), Inches(4.2),
        [
            "C 端：独立漫剧 / 解说漫 / 竖屏短剧创作者",
            "B 端：2–10 人小工作室、内容团队",
            "",
            "核心需求：多集资产一致、单镜可控、9:16 成片、成本透明",
            "",
            "地理：中国市场优先（手机登录、人民币积分）",
            "增长：产品已预留中/英/日/韩/印地五语，便于后续出海",
            "",
            "付费动机：省返工时间、提高成片率、系列化产能",
        ],
        size=12, color=MUTED, spacing=5,
    )
    add_rect(s, Inches(6.85), Inches(1.45), Inches(5.9), Inches(5.2))
    add_text(s, Inches(7.1), Inches(1.65), Inches(5.4), Inches(0.35), "竞品与我们的位置", size=15, bold=True, color=ACCENT2)
    add_paras(
        s, Inches(7.1), Inches(2.15), Inches(5.4), Inches(4.2),
        [
            "大厂链路工具：能力全、生态重，独立创作者迁移成本高。",
            "一键成片 Agent：上手快，精修与系列一致性不足。",
            "通用文生视频：单条强，缺剧本—资产—分镜工程化。",
            "",
            "FilmFlow 切口：",
            "· 漫剧/短剧多集生产场景",
            "· 导演可控深度 > 黑盒速度",
            "· 开放模型 + 中立导出规格",
            "· 两人轻团队 + 积分加价变现",
        ],
        size=12, color=MUTED, spacing=4,
    )
    footer(s, 6)

    # 7 产品技术
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "05  PRODUCT & TECH", "产品与核心技术", "工作流工具 + 国内主流模型 API 聚合")
    add_text(s, MARGIN, Inches(1.35), Inches(12), Inches(0.28), "产品模块", size=13, bold=True, color=ACCENT)
    mods = [
        ("剧本", "导入编辑 · AI 润色"),
        ("资产", "定妆锁定 · 文生图"),
        ("分镜", "@ 引用 · 文生视频"),
        ("自由创作", "多模态对话入口"),
        ("成片*", "时间线 · 规格导出"),
    ]
    for i, (h, b) in enumerate(mods):
        x = MARGIN + i * Inches(2.45)
        add_rect(s, x, Inches(1.65), Inches(2.3), Inches(1.15))
        add_text(s, x + Inches(0.1), Inches(1.75), Inches(2.1), Inches(0.3), h, size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        add_text(s, x + Inches(0.1), Inches(2.15), Inches(2.1), Inches(0.5), b, size=11, color=MUTED, align=PP_ALIGN.CENTER)

    add_text(s, MARGIN, Inches(2.95), Inches(12), Inches(0.28), "接入模型（国内主流，可路由切换）", size=13, bold=True, color=ACCENT)
    # model cards
    model_cols = [
        ("文生图", "阿里 · 通义万相\n字节 · 即梦 / Seedream 系\n（资产定妆、角色场景出图）", ACCENT),
        ("文生视频", "字节 · Seedance 2.0（主力变现）\n快手 · 可灵 Kling\n阿里 · 通义万相视频\n（分镜镜头、成片片段）", ACCENT2),
        ("工程能力", "多模型 API 统一接入层\n任务队列 · 失败重试 · 计量扣费\n用户侧按模型/时长选参", ACCENT),
    ]
    for i, (h, b, c) in enumerate(model_cols):
        x = MARGIN + i * Inches(4.1)
        add_rect(s, x, Inches(3.3), Inches(3.9), Inches(2.35))
        add_bar(s, x, Inches(3.3), Inches(3.9), Inches(0.08), c)
        add_text(s, x + Inches(0.2), Inches(3.5), Inches(3.5), Inches(0.35), h, size=14, bold=True, color=c)
        add_text(s, x + Inches(0.2), Inches(3.95), Inches(3.5), Inches(1.5), b, size=12, color=MUTED)

    add_text(
        s, MARGIN, Inches(5.85), Inches(12.2), Inches(0.85),
        "不自训大模型：采购云厂商 API Token，工作流与一致性能力做产品壁垒。场景：上传剧本 → 万相等出定妆图 → Seedance/可灵出分镜视频 → 精修导出竖屏母带。",
        size=12, color=MUTED,
    )
    footer(s, 7)

    # 8 商业模式
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "06  BUSINESS MODEL", "商业模式与盈利", "工具免费入口 · 积分充值 · API 加价赚差价")
    cards = [
        ("怎么赚钱", "向用户提供创作工具；用户充值积分后调用文生图 / 文生视频等 API。平台按「采购成本 + 加价」扣积分，差价即毛利。主力利润在视频生成调用量。"),
        ("定价逻辑（示例）", "字节 Seedance 2.0：采购约 ¥1 / 秒，平台定价 ¥1.1 / 秒，毛利 ¥0.1 / 秒。文生图等同理：高于 Token 采购价小幅加价，保证可感知性价比。"),
        ("计费形态", "用户充值积分包（按金额兑换）；生成时按所选模型、时长/张数实时扣费；成本面板展示预估，降低「烧光才发现」。"),
        ("获客与增长", "模板一键开项目；创作者社群与短剧渠道；多模型可选形成复购；调用量规模化后议价采购、可微调加价率。"),
    ]
    for i, (h, b) in enumerate(cards):
        x = MARGIN + (i % 2) * Inches(6.2)
        y = Inches(1.5) + (i // 2) * Inches(2.5)
        add_rect(s, x, y, Inches(5.95), Inches(2.25))
        add_text(s, x + Inches(0.3), y + Inches(0.25), Inches(5.3), Inches(0.35), h, size=14, bold=True, color=ACCENT if i % 2 == 0 else ACCENT2)
        add_text(s, x + Inches(0.3), y + Inches(0.7), Inches(5.3), Inches(1.35), b, size=12, color=MUTED)
    footer(s, 8)

    # 9 团队
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "07  TEAM", "核心团队", "2 人轻量团队 · 请补充真实姓名与履历")
    add_rect(s, MARGIN, Inches(1.45), Inches(12.2), Inches(2.35))
    add_text(s, MARGIN + Inches(0.25), Inches(1.6), Inches(11.7), Inches(0.3), "成员构成（2 人）", size=14, bold=True, color=ACCENT)
    add_paras(
        s, MARGIN + Inches(0.25), Inches(2.05), Inches(11.7), Inches(1.5),
        [
            "成员 A【姓名】：产品 + 前端 / 全栈 —— 负责工作流体验、模型接入与计费计量；背景：【请填写】",
            "成员 B【姓名】：研发 / 运营兼 —— 负责 API 对接、任务队列、用户增长与客服转化；背景：【请填写】",
            "原则：两人成军，决策快、迭代快；非核心视觉与法务可按需外协。",
        ],
        size=13, color=MUTED, spacing=8,
    )
    add_rect(s, MARGIN, Inches(4.0), Inches(5.95), Inches(2.55))
    add_text(s, MARGIN + Inches(0.25), Inches(4.2), Inches(5.4), Inches(0.3), "已具备能力", size=14, bold=True, color=ACCENT2)
    add_paras(
        s, MARGIN + Inches(0.25), Inches(4.65), Inches(5.4), Inches(1.7),
        [
            "· 可演示的完整前端工作流",
            "· 多模型 API 聚合与积分加价路径清晰",
            "· 产品差异化与路线图已沉淀",
        ],
        size=12, color=MUTED, spacing=6,
    )
    add_rect(s, Inches(6.8), Inches(4.0), Inches(5.95), Inches(2.55))
    add_text(s, Inches(7.05), Inches(4.2), Inches(5.4), Inches(0.3), "分工边界", size=14, bold=True, color=ACCENT)
    add_paras(
        s, Inches(7.05), Inches(4.65), Inches(5.4), Inches(1.7),
        [
            "A：导演台产品、前端、扣费展示",
            "B：模型供应商对接、稳定性、获客",
            "共同：定价加价率、内容合规与迭代优先级",
        ],
        size=12, color=MUTED, spacing=6,
    )
    footer(s, 9)

    # 10 规划
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "08  ROADMAP", "发展规划", "短中长期 · 可验收")
    phases = [
        ("短期 · 12 个月", "· 接真 API：万相/可灵/Seedance\n· 积分充值与扣费上线\n· 资产锁定 + Draft\n· 时间线 / 导出\n· 验证视频加价毛利\n· 种子创作者调用量", ACCENT),
        ("中期 · 2–3 年", "· 模型矩阵扩展与议价\n· Agent 托管模式成熟\n· 跨集资产与模板库\n· 标杆客户与案例\n· 知识产权积累\n· 稳定积分消耗营收", ACCENT2),
        ("长期 · 3–5 年", "· 规模化与多语言增长\n· 合作伙伴生态\n· 行业工作台品牌\n· 合规与导出标准\n· 可选企业定制线", ACCENT),
    ]
    for i, (h, b, c) in enumerate(phases):
        x = MARGIN + i * Inches(4.1)
        add_rect(s, x, Inches(1.5), Inches(3.9), Inches(5.1))
        add_bar(s, x, Inches(1.5), Inches(3.9), Inches(0.1), c)
        add_text(s, x + Inches(0.2), Inches(1.85), Inches(3.5), Inches(0.55), h, size=15, bold=True, color=c, align=PP_ALIGN.CENTER)
        add_text(s, x + Inches(0.25), Inches(2.7), Inches(3.4), Inches(3.5), b, size=13, color=MUTED)
    footer(s, 10)

    # 11 财务
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "09  FINANCE", "财务预期（示意）", "保守假设 · 非正式审计口径 · 可按实际调整")
    add_text(s, MARGIN, Inches(1.5), Inches(12), Inches(0.35), "假设：收入=用户积分充值；COGS≈模型 API 采购；视频主力加价约 10%（例：¥1→¥1.1，毛利 ¥0.1/秒）。示意非审计口径。", size=12, color=DIM)
    headers = ["指标", "M3", "M6", "M12", "M24"]
    rows = [
        ["充值用户（累计）", "80", "350", "1,200", "4,500"],
        ["月积分消耗 GMV（万元）", "3", "15", "55", "180"],
        ["月毛利（万元，估）", "0.3", "1.5", "5.5", "20"],
        ["视频加价毛利率", "~9–12%", "~10%", "~10–15%", "议价后提升"],
        ["团队规模", "2", "2–3", "3–4", "5–6"],
    ]
    xs = [MARGIN, Inches(4.0), Inches(6.2), Inches(8.4), Inches(10.6)]
    for i, h in enumerate(headers):
        add_text(s, xs[i], Inches(2.05), Inches(2.0), Inches(0.35), h, size=13, bold=True, color=ACCENT)
    add_bar(s, MARGIN, Inches(2.4), Inches(11.9), Pt(1), RGBColor(0x2A, 0x31, 0x3E))
    for r, row in enumerate(rows):
        y = Inches(2.55) + r * Inches(0.55)
        for i, cell in enumerate(row):
            add_text(s, xs[i], y, Inches(2.0), Inches(0.45), cell, size=12, bold=(i == 0), color=WHITE if i == 0 else MUTED)
    add_paras(
        s, MARGIN, Inches(5.5), Inches(12), Inches(1.3),
        [
            "单位经济锚点：Seedance 2.0 等视频 API 按秒加价；文生图按张加价。利润随调用秒数/张数线性放大。",
            "盈亏关键：日均视频生成秒数、加价率、坏账与退款、供应商调价。Draft 预览降低无效高清消耗。",
        ],
        size=12, color=MUTED, spacing=6,
    )
    footer(s, 11)

    # 12 风险
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "10  RISKS", "风险与应对")
    risks = [
        ("技术", "供应商调价 / 限流、模型效果波动", "多模型路由（万相/可灵/Seedance）；可调加价率；队列与重试。"),
        ("市场", "大厂挤压、获客同质化", "深耕多集可控工作流；模板转化；开放多模型降低单厂绑定。"),
        ("运营", "仅 2 人带宽有限", "聚焦积分闭环与主力视频模型；非核心外协；流程标准化。"),
        ("交付", "计费/对账误差影响毛利", "按秒/张精确计量；成本面板；先上视频扣费再扩展。"),
    ]
    for i, (h, risk, act) in enumerate(risks):
        y = Inches(1.4) + i * Inches(1.3)
        add_rect(s, MARGIN, y, Inches(12.2), Inches(1.15))
        add_text(s, MARGIN + Inches(0.25), y + Inches(0.15), Inches(1.5), Inches(0.8), h, size=14, bold=True, color=ACCENT)
        add_text(s, MARGIN + Inches(1.9), y + Inches(0.15), Inches(4.3), Inches(0.85), "风险：" + risk, size=12, color=MUTED)
        add_text(s, MARGIN + Inches(6.3), y + Inches(0.15), Inches(5.6), Inches(0.85), "应对：" + act, size=12, color=MUTED)
    footer(s, 12)

    # 13 附录+收束
    s = prs.slides.add_slide(blank)
    add_bg(s)
    title_block(s, "11  APPENDIX", "附录与联系", "佐证材料按实际附上")
    items = [
        ("产品截图 / Demo 录屏", "工作流与自由创作界面"),
        ("Demo 访问方式", "【请填写预览链接或部署说明】"),
        ("知识产权", "软著 / 专利【状态】"),
        ("团队简历", "核心成员一页纸附件"),
    ]
    for i, (h, b) in enumerate(items):
        x = MARGIN + (i % 2) * Inches(6.2)
        y = Inches(1.5) + (i // 2) * Inches(1.5)
        add_rect(s, x, y, Inches(5.95), Inches(1.3))
        add_text(s, x + Inches(0.25), y + Inches(0.25), Inches(5.4), Inches(0.35), h, size=14, bold=True, color=ACCENT)
        add_text(s, x + Inches(0.25), y + Inches(0.7), Inches(5.4), Inches(0.4), b, size=12, color=MUTED)
    add_text(s, MARGIN, Inches(4.8), Inches(12), Inches(0.4), "让每个创作者，都有一座导演台", size=20, bold=True, color=WHITE)
    add_text(s, MARGIN, Inches(5.4), Inches(12), Inches(0.35), "FilmFlow —— 从一句话到一部片", size=15, color=ACCENT2)
    add_text(s, MARGIN, Inches(6.1), Inches(12), Inches(0.35), "联系人：【姓名】 【手机】 【邮箱】", size=13, color=MUTED)
    footer(s, 13)

    out_dir = os.path.dirname(os.path.abspath(__file__))
    outs = [
        os.path.join(out_dir, "FilmFlow_OPC_Project_Plan.pptx"),
        os.path.join(out_dir, "FilmFlow_项目计划书.pptx"),
    ]
    saved = []
    for path in outs:
        try:
            prs.save(path)
            saved.append(path)
            print(path)
        except PermissionError:
            alt = path.replace(".pptx", "_v3.pptx")
            prs.save(alt)
            saved.append(alt)
            print("LOCKED, wrote:", alt)
    return saved[0] if saved else None


if __name__ == "__main__":
    build()
