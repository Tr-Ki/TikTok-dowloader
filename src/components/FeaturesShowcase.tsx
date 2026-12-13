import {
  ArrowUpRight,
  Camera,
  Check,
  Film,
  FolderArchive,
  Layers,
  Minus,
  Scissors,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { MouseEvent } from 'react';
import { useState } from 'react';

type FeatureCategory = 'all' | 'studio' | 'creator' | 'mobile';

interface FeatureItem {
  id: string;
  category: Exclude<FeatureCategory, 'all'>;
  categoryLabel: string;
  title: string;
  description: string;
  specs: string[];
  spanClass: string;
  featured?: boolean;
  icon: 'film' | 'scissors' | 'sliders' | 'camera' | 'zip' | 'creator' | 'batch' | 'pwa';
}

const FEATURES: FeatureItem[] = [
  {
    id: 'watermark-uhd',
    category: 'studio',
    categoryLabel: 'Chất lượng gốc & Tương thích',
    title: 'Xóa logo nguyên bản & Chuẩn hóa H.264 cho Windows',
    description:
      'Trích xuất trực tiếp luồng video sạch không watermark từ TikTok CDN, kèm công tắc so sánh trước/sau. Tự động phát hiện chuẩn nén HEVC gây lỗi màn hình đen trên Windows (0xc00d5212) để chuyển sang H.264 phát mượt trên mọi thiết bị.',
    specs: ['H.264 & HEVC', 'Tối đa 1080p HD', 'So sánh trước / sau'],
    spanClass: 'lg:col-span-7',
    featured: true,
    icon: 'film',
  },
  {
    id: 'trim-gif-mp3',
    category: 'studio',
    categoryLabel: 'Cắt nhanh trước khi lưu',
    title: 'Cắt đoạn theo giây · Xuất GIF & Nhạc chuông MP3',
    description:
      'Chọn mốc bắt đầu/kết thúc trực tiếp trên trình phát và xuất ngay phân đoạn bạn cần dưới dạng Video MP4, ảnh động GIF (≤15s) hoặc nhạc chuông MP3 192kbps.',
    specs: ['Trim 0.5s', 'GIF 12fps', 'MP3 192kbps'],
    spanClass: 'lg:col-span-5',
    icon: 'scissors',
  },
  {
    id: 'broll-editor',
    category: 'studio',
    categoryLabel: 'Tối ưu cho Editor',
    title: 'Chế độ B-Roll: Tắt tiếng & Khung hình 16:9 / 1:1',
    description:
      'Một chạm để tách bỏ hoàn toàn track âm thanh lấy footage sạch, đồng thời chuyển video dọc 9:16 sang khung ngang 16:9 hoặc 1:1 với lớp nền làm mờ tự động.',
    specs: ['Tắt âm (-an)', '16:9 Nền mờ', '1:1 Vuông'],
    spanClass: 'lg:col-span-5',
    icon: 'sliders',
  },
  {
    id: 'frame-grabber',
    category: 'studio',
    categoryLabel: 'Trích xuất ảnh tĩnh',
    title: 'Chụp khung hình sắc nét (PNG) theo bước 0.1 giây',
    description:
      'Tua tiến hoặc lùi từng bước ±0.1s và ±1s ngay trên trình phát sạch logo để bắt đúng khoảnh khắc đẹp nhất, xuất ảnh PNG đúng độ phân giải gốc ngay trên trình duyệt.',
    specs: ['Bước tua 0.1s', 'PNG độ phân giải gốc', 'Xử lý tức thì'],
    spanClass: 'lg:col-span-7',
    icon: 'camera',
  },
  {
    id: 'slideshow-suite',
    category: 'mobile',
    categoryLabel: 'Bài đăng dạng ảnh',
    title: 'Slideshow trọn gói: Nén .ZIP & Ghép Video MP4',
    description:
      'Tải toàn bộ bộ ảnh gốc sạch logo trong một tệp .ZIP duy nhất, hoặc tự động ghép tất cả ảnh cùng nhạc nền gốc thành video MP4 1080p với tốc độ chuyển cảnh tùy chọn.',
    specs: ['1 chạm .ZIP', 'MP4 + Nhạc gốc', 'Tối đa 20 ảnh'],
    spanClass: 'lg:col-span-6',
    icon: 'zip',
  },
  {
    id: 'creator-kit-ai',
    category: 'creator',
    categoryLabel: 'Phân tích & Kịch bản AI',
    title: 'Creator Research Kit & Phụ đề AI chuẩn .SRT',
    description:
      'Tự động tính Engagement Rate (ER%), gom toàn bộ #Hashtag & @Mention để sao chép 1 chạm, đồng thời bóc tách lời thoại bằng AI và xuất phụ đề .SRT cho CapCut/Premiere.',
    specs: ['Engagement Rate', 'Gom #Hashtag', 'Phụ đề .SRT'],
    spanClass: 'lg:col-span-6',
    icon: 'creator',
  },
  {
    id: 'batch-collections-csv',
    category: 'creator',
    categoryLabel: 'Dữ liệu hàng loạt',
    title: 'Tải 5 link song song · Thư mục & Xuất CSV',
    description:
      'Dán danh sách tối đa 5 liên kết TikTok mỗi lượt để trích xuất song song. Lưu cục bộ theo thư mục ý tưởng và xuất bảng CSV chuẩn UTF-8 mở trực tiếp trong Excel.',
    specs: ['5 link / lượt', '5 thư mục', 'Xuất CSV Excel'],
    spanClass: 'lg:col-span-6',
    icon: 'batch',
  },
  {
    id: 'pwa-mobile',
    category: 'mobile',
    categoryLabel: 'Di động & PWA',
    title: 'Cài như App (PWA) & Chia sẻ thẳng từ TikTok',
    description:
      'Cài TikClean lên màn hình chính iPhone/Android chạy toàn màn hình, hỗ trợ Web Share Target để gửi link trực tiếp từ nút Chia sẻ trong ứng dụng TikTok.',
    specs: ['PWA iOS & Android', 'Web Share Target', 'Điều hướng 1 tay'],
    spanClass: 'lg:col-span-6',
    icon: 'pwa',
  },
];

const COMPARISON_ROWS = [
  {
    capability: 'Sửa lỗi đen hình Windows (HEVC → H.264)',
    generic: 'Chỉ trả link gốc, Windows báo lỗi thiếu codec',
    tikclean: 'Tự nhận diện HEVC và chuyển sang H.264 mượt mà',
  },
  {
    capability: 'Cắt đoạn video, xuất GIF, MP3 & B-Roll 16:9 / Mute',
    generic: 'Không có — phải tải toàn bộ rồi mở app dựng',
    tikclean: 'Cắt theo mốc giây, xuất MP4 / GIF / MP3, Mute & 16:9',
  },
  {
    capability: 'Chụp khung hình nét gốc (PNG) từng 0.1 giây',
    generic: 'Không có',
    tikclean: 'Tua chính xác 0.1s và xuất PNG đúng độ phân giải gốc',
  },
  {
    capability: 'Xử lý bài đăng Slideshow nhiều ảnh',
    generic: 'Tải lẻ từng ảnh thủ công',
    tikclean: 'Tải 1 chạm .ZIP hoặc ghép thành video MP4 có nhạc',
  },
  {
    capability: 'Nghiên cứu kênh & Kịch bản (ER%, Hashtag, .SRT, CSV)',
    generic: 'Không có',
    tikclean: 'Đo ER%, gom Hashtag, bóc lời thoại .SRT & xuất CSV',
  },
  {
    capability: 'Tối ưu di động, cài App PWA & Share từ TikTok',
    generic: 'Dính quảng cáo che màn hình, sao chép thủ công',
    tikclean: 'Sạch quảng cáo, cài PWA & nhận link qua Share Sheet',
  },
];

const CATEGORY_TABS: Array<{ id: FeatureCategory; label: string }> = [
  { id: 'all', label: 'Tất cả (8)' },
  { id: 'studio', label: 'Video & Studio (4)' },
  { id: 'creator', label: 'Creator & AI (2)' },
  { id: 'mobile', label: 'Slideshow & Di động (2)' },
];

function handleCardSpotlight(e: MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
}

function renderFeatureIcon(icon: FeatureItem['icon'], featured?: boolean) {
  const cls = `h-4 w-4 shrink-0 ${featured ? 'text-[#ff2e54]' : 'text-[#00e5c3]'}`;
  switch (icon) {
    case 'film':
      return <Film className={cls} aria-hidden="true" />;
    case 'scissors':
      return <Scissors className={cls} aria-hidden="true" />;
    case 'sliders':
      return <SlidersHorizontal className={cls} aria-hidden="true" />;
    case 'camera':
      return <Camera className={cls} aria-hidden="true" />;
    case 'zip':
      return <FolderArchive className={cls} aria-hidden="true" />;
    case 'creator':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'batch':
      return <Layers className={cls} aria-hidden="true" />;
    case 'pwa':
      return <Smartphone className={cls} aria-hidden="true" />;
  }
}

interface FeaturesShowcaseProps {
  onTrySampleVideo: () => void;
  onSwitchToBatch: () => void;
}

export function FeaturesShowcase({
  onTrySampleVideo,
  onSwitchToBatch,
}: FeaturesShowcaseProps) {
  const [activeCategory, setActiveCategory] = useState<FeatureCategory>('all');

  const visibleFeatures =
    activeCategory === 'all'
      ? FEATURES
      : FEATURES.filter((item) => item.category === activeCategory);

  return (
    <section
      id="features"
      aria-label="Giới thiệu đầy đủ tính năng của TikClean"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 border-t border-white/[0.06]"
    >
      <div className="mx-auto max-w-5xl">
        {/* Section Header + Spring Category Filter */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.03em] text-[#f5f7fa] text-balance leading-[1.12]">
              Xưởng xử lý TikTok toàn diện ngay trên trình duyệt
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#949ba8] leading-relaxed">
              Từ xóa watermark chuẩn H.264, cắt clip GIF/MP3, chụp ảnh PNG tới bóc tách phụ đề AI .SRT và lưu bảng nghiên cứu Excel.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Lọc nhóm tính năng"
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-white/[0.07] bg-[#0b0d13] p-1 self-start shrink-0"
          >
            {CATEGORY_TABS.map((tab) => {
              const isSelected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`relative rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected ? 'text-[#f5f7fa]' : 'text-[#6c7382] hover:text-[#d0d5df]'
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="feature-category-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#1a1f2b] shadow-[inset_0_1px_0_rgba(255,255,255,0.09)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bento Grid with GPU Spotlight */}
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {visibleFeatures.map((feature, idx) => (
            <motion.article
              layout
              key={feature.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: idx * 0.03,
                ease: [0.22, 1, 0.36, 1],
              }}
              onMouseMove={handleCardSpotlight}
              className={`${
                activeCategory === 'all' ? feature.spanClass : 'lg:col-span-6'
              } spotlight-card group relative overflow-hidden rounded-3xl p-6 sm:p-7 transition-all hover:-translate-y-0.5 ${
                feature.featured
                  ? 'studio-surface border-[#ff2e54]/30 shadow-[0_20px_50px_-20px_rgba(255,46,84,0.28)]'
                  : feature.category === 'creator'
                    ? 'studio-surface-subtle hover:border-indigo-400/35'
                    : feature.category === 'mobile'
                      ? 'studio-surface-subtle hover:border-[#00e5c3]/35'
                      : 'studio-surface-subtle hover:border-[#ff2e54]/30'
              }`}
            >
              {/* Subtle ambient corner glow per category */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full blur-2xl opacity-45 transition-opacity group-hover:opacity-80 ${
                  feature.category === 'studio'
                    ? 'bg-[#ff2e54]/20'
                    : feature.category === 'creator'
                      ? 'bg-indigo-500/20'
                      : 'bg-[#00e5c3]/20'
                }`}
              />
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${
                      feature.featured
                        ? 'border-[#ff2e54]/25 bg-[#ff2e54]/10'
                        : 'border-white/[0.08] bg-white/[0.03]'
                    }`}
                  >
                    {renderFeatureIcon(feature.icon, feature.featured)}
                  </span>
                  <span className="text-xs font-medium text-[#8a92a1]">
                    {feature.categoryLabel}
                  </span>
                </div>

                {feature.featured ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00e5c3]/25 bg-[#00e5c3]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#00e5c3]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#00e5c3]" aria-hidden="true" />
                    H.264 Ready
                  </span>
                ) : null}
              </div>

              <h3 className="mt-4 font-display text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#f5f7fa] leading-snug">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm text-[#949ba8] leading-relaxed">
                {feature.description}
              </p>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {feature.specs.map((spec) => (
                  <span
                    key={spec}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-1 font-mono text-[11px] text-[#b5bcc9]"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </motion.article>
          ))}
        </div>

        {/* Comparison Table */}
        <div className="mt-12 studio-surface-subtle rounded-3xl overflow-hidden">
          <div className="flex flex-col gap-3 px-6 py-5 border-b border-white/[0.06] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-[#f5f7fa]">
                Khác biệt so với công cụ tải thông thường
              </h3>
              <p className="mt-0.5 text-xs text-[#8a92a1]">
                Thiết kế cho cả người dùng phổ thông lẫn Editor, Creator và đội ngũ sản xuất nội dung.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onTrySampleVideo}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ff2e54] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#ff3f63] active:scale-95 transition-all cursor-pointer"
              >
                <span>Thử với video mẫu</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onSwitchToBatch}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-[#d0d5df] hover:bg-white/[0.07] hover:text-white active:scale-95 transition-all cursor-pointer"
              >
                <span>Mở chế độ hàng loạt</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] text-[#7a8190]">
                  <th className="px-6 py-3.5 font-medium">Tính năng</th>
                  <th className="px-6 py-3.5 font-medium">Web tải thông thường</th>
                  <th className="px-6 py-3.5 font-semibold text-[#00e5c3]">TikClean Studio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability} className="hover:bg-white/[0.015] transition-colors">
                    <td className="px-6 py-4 font-medium text-[#e6e9f0]">{row.capability}</td>
                    <td className="px-6 py-4 text-[#7a8190]">
                      <span className="inline-flex items-center gap-1.5">
                        <Minus className="h-3.5 w-3.5 text-[#5b6270] shrink-0" aria-hidden="true" />
                        <span>{row.generic}</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[#d8f3ee]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-[#00e5c3] shrink-0" aria-hidden="true" />
                        <span>{row.tikclean}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
