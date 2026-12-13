import {
  ArrowUpRight,
  BarChart3,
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
import { useState } from 'react';

type FeatureCategory = 'all' | 'studio' | 'creator' | 'mobile';

interface FeatureItem {
  id: string;
  number: string;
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
    number: '01.',
    category: 'studio',
    categoryLabel: 'Chất lượng gốc & Tương thích',
    title: 'Xóa logo nguyên bản & Nâng nét 2K / 4K chuẩn H.264',
    description:
      'Trích xuất trực tiếp luồng video sạch không watermark từ TikTok CDN, kèm công tắc so sánh bản đã xóa logo và bản gốc. Tự động phát hiện chuẩn nén HEVC (H.265) gây lỗi màn hình đen trên Windows (0xc00d5212) để chuyển sang H.264 phát mượt trên mọi thiết bị, đồng thời hỗ trợ nâng nét Lanczos lên 2K (1440p) và 4K (2160p) trên máy chủ FFmpeg.',
    specs: ['H.264 & HEVC', '720p · 1080p · 2K · 4K', 'So sánh trước / sau'],
    spanClass: 'lg:col-span-7',
    featured: true,
    icon: 'film',
  },
  {
    id: 'trim-gif-mp3',
    number: '02.',
    category: 'studio',
    categoryLabel: 'Cắt nhanh trước khi lưu',
    title: 'Cắt đoạn theo giây · Xuất GIF & Nhạc chuông MP3',
    description:
      'Chọn mốc bắt đầu và kết thúc trực tiếp hoặc bấm "Lấy mốc đang xem" theo đúng giây trên trình phát. Xuất ngay đúng phân đoạn bạn cần dưới dạng Video MP4, ảnh động GIF tối ưu bảng màu (tối đa 15 giây) hoặc nhạc chuông MP3 192kbps mà không phải tải cả tệp dài về rồi cắt thủ công.',
    specs: ['Trim chính xác 0.5s', 'GIF 12fps (≤15s)', 'MP3 192kbps'],
    spanClass: 'lg:col-span-5',
    icon: 'scissors',
  },
  {
    id: 'broll-editor',
    number: '03.',
    category: 'studio',
    categoryLabel: 'Tối ưu cho Editor',
    title: 'Chế độ B-Roll: Tắt tiếng & Đổi khung hình 16:9 / 1:1',
    description:
      'Chuẩn bị tư liệu dựng cho YouTube, Reels hoặc Facebook ngay lúc tải. Một chạm để tách bỏ hoàn toàn track âm thanh (-an) lấy footage sạch, đồng thời chuyển video dọc 9:16 sang khung ngang 16:9 hoặc 1:1 vuông với lớp nền làm mờ tự động thay cho viền đen cứng.',
    specs: ['Tắt âm thanh (-an)', '16:9 YouTube nền mờ', '1:1 Vuông nền mờ'],
    spanClass: 'lg:col-span-5',
    icon: 'sliders',
  },
  {
    id: 'frame-grabber',
    number: '04.',
    category: 'studio',
    categoryLabel: 'Trích xuất ảnh tĩnh',
    title: 'Chụp khung hình sắc nét (PNG) theo bước 0.1 giây',
    description:
      'Tua tiến hoặc lùi từng bước -1s, -0.1s, +0.1s, +1s ngay trên trình phát sạch logo để bắt đúng khoảnh khắc đẹp nhất làm ảnh bìa hoặc tư liệu thiết kế. Xuất ảnh PNG đúng độ phân giải gốc của khung hình ngay trên trình duyệt, hoàn toàn không dính chữ phủ hay biểu tượng giao diện TikTok.',
    specs: ['Bước tua 0.1 giây', 'Ảnh PNG độ phân giải gốc', 'Xử lý tức thì trên máy'],
    spanClass: 'lg:col-span-7',
    icon: 'camera',
  },
  {
    id: 'slideshow-suite',
    number: '05.',
    category: 'mobile',
    categoryLabel: 'Xử lý bài đăng dạng ảnh',
    title: 'Bộ xử lý Slideshow trọn gói: Nén .ZIP & Ghép Video MP4',
    description:
      'Không còn cảnh lưu tay từng ảnh một. Tải toàn bộ bộ ảnh gốc sạch logo trong một tệp .ZIP duy nhất ngay trên trình duyệt, hoặc tự động ghép tất cả ảnh cùng nhạc nền gốc thành một video MP4 Full HD 1080p với tốc độ chuyển cảnh tùy chọn (2s, 2.5s hoặc 3.5s mỗi ảnh).',
    specs: ['1 chạm tải .ZIP', 'Ghép MP4 1080p + Nhạc gốc', 'Hỗ trợ tới 20 ảnh'],
    spanClass: 'lg:col-span-6',
    icon: 'zip',
  },
  {
    id: 'creator-kit-ai',
    number: '06.',
    category: 'creator',
    categoryLabel: 'Phân tích & Kịch bản AI',
    title: 'Creator Research Kit & Bóc tách lời thoại chuẩn .SRT',
    description:
      'Tự động tính Tỷ lệ tương tác (Engagement Rate), tỷ lệ Tim/Bình luận/Chia sẻ trên lượt xem và trích xuất toàn bộ #Hashtag & @Mention để sao chép 1 chạm. Tích hợp nhận diện giọng nói AI giúp bóc tách lời thoại, tóm tắt câu mở đầu (Hook) và tải tệp phụ đề .SRT nhập thẳng vào CapCut hay Premiere.',
    specs: ['Engagement Rate (ER)', 'Gom #Hashtag 1 chạm', 'Lời thoại & Phụ đề .SRT'],
    spanClass: 'lg:col-span-6',
    icon: 'creator',
  },
  {
    id: 'batch-collections-csv',
    number: '07.',
    category: 'creator',
    categoryLabel: 'Quản lý dữ liệu hàng loạt',
    title: 'Tải hàng loạt 5 link · Thư mục bộ sưu tập & Xuất CSV',
    description:
      'Dán danh sách tối đa 5 liên kết TikTok mỗi lượt để trích xuất song song. Mọi video đã xử lý được lưu cục bộ an toàn trên trình duyệt, phân loại gọn theo thư mục (Ý tưởng quay, Nhạc hay, Meme, Học hỏi) và xuất bảng CSV chuẩn UTF-8 mở trực tiếp trong Excel.',
    specs: ['5 link / lượt', '5 thư mục phân loại', 'Xuất CSV mở ngay trên Excel'],
    spanClass: 'lg:col-span-6',
    icon: 'batch',
  },
  {
    id: 'pwa-mobile',
    number: '08.',
    category: 'mobile',
    categoryLabel: 'Trải nghiệm di động',
    title: 'Cài đặt như App (PWA) & Chia sẻ thẳng từ ứng dụng TikTok',
    description:
      'Cài TikClean trực tiếp lên màn hình chính iPhone hoặc Android chạy toàn màn hình không cần qua kho ứng dụng. Hỗ trợ Web Share Target để chia sẻ link trực tiếp từ nút Chia sẻ của TikTok sang TikClean, thanh thao tác một tay ở cạnh dưới điện thoại và xem lại lịch sử ngay cả khi ngoại tuyến.',
    specs: ['PWA iOS & Android', 'Web Share Target', 'Thanh điều hướng 1 tay'],
    spanClass: 'lg:col-span-6',
    icon: 'pwa',
  },
];

const COMPARISON_ROWS = [
  {
    capability: 'Sửa lỗi đen hình Windows (HEVC → H.264) & nâng nét 2K / 4K',
    generic: 'Chỉ trả link gốc, Windows thường báo lỗi thiếu codec',
    tikclean: 'Tự nhận diện HEVC, chuyển H.264 và hỗ trợ 2K / 4K Lanczos',
  },
  {
    capability: 'Cắt đoạn video, xuất GIF, cắt nhạc chuông & B-Roll 16:9 / Mute',
    generic: 'Không có — phải tải toàn bộ rồi mở phần mềm dựng để cắt',
    tikclean: 'Cắt theo mốc giây, xuất MP4 / GIF / MP3, Mute & 16:9 / 1:1',
  },
  {
    capability: 'Chụp khung hình nét gốc (PNG) từng 0.1 giây',
    generic: 'Không có',
    tikclean: 'Tua chính xác 0.1s và xuất PNG đúng độ phân giải video gốc',
  },
  {
    capability: 'Xử lý bài đăng Slideshow nhiều ảnh',
    generic: 'Tải lẻ từng ảnh thủ công',
    tikclean: 'Tải 1 chạm tất cả ảnh (.ZIP) hoặc ghép thành video MP4 có nhạc',
  },
  {
    capability: 'Nghiên cứu kênh & Kịch bản (ER, Hashtag, Lời thoại .SRT, CSV)',
    generic: 'Không có',
    tikclean: 'Đo ER%, gom Hashtag, bóc lời thoại AI .SRT và xuất Excel/CSV',
  },
  {
    capability: 'Tối ưu điện thoại, cài App PWA & Chia sẻ thẳng từ TikTok',
    generic: 'Trang web dính quảng cáo che màn hình, phải sao chép thủ công',
    tikclean: 'Sạch quảng cáo, cài PWA toàn màn hình & nhận link qua Share',
  },
];

const CATEGORY_TABS: Array<{ id: FeatureCategory; label: string }> = [
  { id: 'all', label: 'Tất cả (8)' },
  { id: 'studio', label: 'Video & Studio (4)' },
  { id: 'creator', label: 'Creator & AI (2)' },
  { id: 'mobile', label: 'Slideshow & Di động (2)' },
];

function renderFeatureIcon(icon: FeatureItem['icon']) {
  const cls = 'h-4 w-4 text-rose-400 shrink-0';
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
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 border-t border-white/5"
    >
      <div className="mx-auto max-w-5xl">
        {/* Section Header + Interactive Category Filter */}
        <div className="flex flex-col gap-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-medium text-rose-400 tracking-wide">
              Bộ công cụ toàn diện · 8 nhóm tính năng thực chiến
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white text-balance leading-[1.15]">
              Hơn cả một công cụ tải video — xưởng xử lý TikTok đầy đủ ngay trên trình duyệt
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
              Mọi tính năng dưới đây đều hoạt động trực tiếp trên TikClean: từ xóa watermark chuẩn H.264, cắt clip GIF/MP3 và chụp ảnh PNG cho tới bóc tách phụ đề AI .SRT và lưu bảng nghiên cứu Excel.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Lọc nhóm tính năng"
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-slate-950/80 p-1 self-start"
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Asymmetric 12-column Bento Feature Grid */}
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {visibleFeatures.map((feature) => (
            <article
              key={feature.id}
              className={`flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/55 p-6 sm:p-7 transition-colors hover:border-white/20 ${
                activeCategory === 'all' ? feature.spanClass : 'lg:col-span-6'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono font-semibold text-rose-400 tabular-nums">
                      {feature.number}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span>{feature.categoryLabel}</span>
                  </div>
                  {renderFeatureIcon(feature.icon)}
                </div>

                <h3 className="mt-3.5 font-display text-lg sm:text-xl font-semibold text-white leading-snug text-balance">
                  {feature.title}
                </h3>

                <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">
                  {feature.description}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-white/8 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-slate-300 tabular-nums">
                {feature.specs.map((spec, idx) => (
                  <span key={spec} className="inline-flex items-center gap-2.5">
                    {idx > 0 ? (
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                    ) : null}
                    <span>{spec}</span>
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>

        {/* Honest Side-by-Side Comparison */}
        <div className="mt-12 rounded-3xl border border-white/10 bg-slate-900/50 overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-white/8 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-semibold text-white">
                Khác biệt thực tế so với các web tải TikTok thông thường
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-400">
                Thiết kế cho cả người dùng phổ thông lẫn Editor, Creator và đội ngũ làm nội dung.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400 whitespace-nowrap shrink-0">
              <BarChart3 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>6 điểm khác biệt cốt lõi</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/8 bg-slate-950/60 text-slate-400">
                  <th scope="col" className="px-6 py-3.5 font-semibold text-slate-300 w-[30%]">
                    Hạng mục
                  </th>
                  <th scope="col" className="px-6 py-3.5 font-semibold text-slate-400 w-[33%]">
                    Web tải thông thường
                  </th>
                  <th scope="col" className="px-6 py-3.5 font-semibold text-white w-[37%]">
                    TikClean Studio
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4 font-medium text-slate-200 align-top">
                      {row.capability}
                    </td>
                    <td className="px-6 py-4 text-slate-400 align-top">
                      <span className="inline-flex items-start gap-2">
                        <Minus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                        <span>{row.generic}</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-100 align-top">
                      <span className="inline-flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span>{row.tikclean}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Focused Action Footer */}
          <div className="flex flex-col gap-3 border-t border-white/8 bg-slate-950/40 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs sm:text-sm text-slate-300">
              Muốn kiểm chứng ngay toàn bộ công cụ Studio, chụp khung hình và Creator Kit?
            </p>
            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={onSwitchToBatch}
                className="text-xs sm:text-sm font-medium text-slate-300 underline decoration-slate-600 underline-offset-4 hover:text-white hover:decoration-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Mở chế độ tải hàng loạt
              </button>
              <button
                type="button"
                onClick={onTrySampleVideo}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md shadow-rose-600/25 hover:from-rose-500 hover:to-rose-600 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
              >
                <span>Thử ngay với video mẫu</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
