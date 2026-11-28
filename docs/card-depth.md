# 牌面深度效果（参考 holo-card-3d 的评估与落地）

参考项目：[deepslit/holo-card-3d](https://github.com/deepslit/holo-card-3d)（MIT）。它是给单张收藏卡离线生成 WebGL2 展示页的工具，和网站「多张 DOM 牌同屏 + 牌面是整张画」的结构不匹配，所以没有整套搬，只借了两样：

1. **牌框全息闪光与星芒**（`src/main.js` 的 `frameFx`，`src/style.css` 的 `.foil` / `.glint`）：纯 CSS。用牌框图做遮罩，光只落在牌框金属上；8 颗四芒星在倾斜高光扫过时亮起。只在翻开的牌和大图上出现；中画质去掉彩虹层，低画质全部关闭。
2. **大图深度视差**（`src/depth.js`）：WebGL2，一个画布盖在弹窗画面层上，沿视线方向按深度图做 10 步步进 + 2 步二分。只在高画质、支持 WebGL2、这张牌在 `DEPTH_IDS` 里时启用，否则保持原来的 CSS 视差。

## 深度图
- `public/cards/depth/<id>.webp`：78 张全部（512×768 灰度，近白远黑，每张约 12～20 KB，合计约 1.1 MB），由 Kaggle 笔记本 `ai/train/kaggle_depth_maps.ipynb`（大牌，含对照）和 `ai/train/kaggle_depth_maps_minor.ipynb`（小牌）用 Depth Anything V2 Small（Apache-2.0）生成。2026-11-28 起 78 张全部启用。
- 和 holo-card-3d 自带的 `--auto-depth`（不用模型：到画面边缘的距离 + 中心高斯 + 0.15 × 亮度）对比，见 `docs/img/compare_major_00/08/17.jpg`（左：原画，中：Depth Anything，右：holo-card-3d 自动深度）：
  - Depth Anything 能分出人物、动物、前景花丛和远景天空的前后，边缘干净；
  - holo-card-3d 的自动深度在满画幅插画上基本是「中间鼓起的枕头」，把月亮、星星这类亮处当成近处。它原本是给抠好的透明人物用的，不适合我们的牌面。
  - 用同一个渲染器左右倾斜对比：Depth Anything 的人物和背景有明显错位（有层次）；自动深度整张画几乎一起平移。

## 和 ChatGPT 生成的深度图对比（力量牌，2026-11-28）
在 ChatGPT 里上传原画，要求「灰度深度图、近白远黑、构图和轮廓完全不变」。见 `docs/img/compare4_major_08.jpg`（左到右：原画、Depth Anything、ChatGPT、holo-card-3d）和 `docs/img/overlay_gpt_major_08.jpg`（红 = 原画轮廓，绿 = ChatGPT 轮廓，黄 = 重合）。
- **它画的不是深度，而是一张「灰度黏土渲染」**：保留了毛发、花瓣的纹理和打光，狮子和奶蛙一样白，前后关系不清楚。纹理进了深度，倾斜时狮子会像浮雕一样鼓包。
- **对不齐**：大轮廓基本重合（奶蛙、月亮），但细节是重画的。狮子鬃毛、玫瑰、叶子错位；底部玫瑰形状变了，中间多画出了台阶。用同一渲染器倾斜，奶蛙搭在狮子身上的手臂被明显拉长。
- 每张都要在网页上手动生成，没法批量，结果也不稳定。

结论：**Depth Anything ＞ ChatGPT ＞ holo-card-3d 自动深度**。网站继续用 Depth Anything 的深度图。
