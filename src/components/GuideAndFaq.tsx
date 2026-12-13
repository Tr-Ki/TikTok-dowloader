import { ChevronDown, Mail } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

const STEPS = [
  {
    number: '01',
    title: 'Sao chép liên kết video TikTok',
    description:
      'Mở ứng dụng hoặc trang web TikTok, nhấn Chia sẻ (Share) tại video muốn lưu và chọn Sao chép liên kết. Hỗ trợ cả link ngắn vt.tiktok.com và vm.tiktok.com.',
  },
  {
    number: '02',
    title: 'Dán liên kết và xử lý xóa logo',
    description:
      'Dán thẳng vào ô nhập liệu (kể cả khi có kèm văn bản giới thiệu). Hệ thống tự lọc URL, phân tích luồng video gốc sạch logo và hiển thị trình phát xem trước.',
  },
  {
    number: '03',
    title: 'Chọn bản H.264, HD 1080p hoặc MP3',
    description:
      'Nhấn tải bản H.264 để phát mượt trên mọi máy Windows, macOS và điện thoại, chọn bản 1080p gốc (HEVC) nếu cần độ phân giải cao nhất, hoặc tách nhạc MP3.',
  },
];

const FAQS = [
  {
    q: 'Tại sao mở video tải về trên Windows bị báo thiếu codec 0xc00d5212 hoặc chỉ nghe tiếng không thấy hình?',
    a: 'Một số video 1080p gốc của TikTok dùng chuẩn nén HEVC (H.265) mà trình phát mặc định trên Windows không cài sẵn. TikClean tự động nhận diện điều này và đưa bản MP4 chuẩn H.264 lên đầu để bạn mở xem ngay có đủ cả hình lẫn tiếng trên mọi máy Windows, hoặc bạn có thể mở bản 1080p HEVC bằng VLC / PotPlayer.',
  },
  {
    q: 'Video tải về có bị mờ hoặc dính logo TikTok ở góc không?',
    a: 'Không. TikClean lấy luồng video sạch trực tiếp từ máy chủ phân phối gốc trước khi chèn watermark, giữ nguyên độ phân giải và tốc độ khung hình ban đầu.',
  },
  {
    q: 'Công cụ có hỗ trợ liên kết rút gọn từ ứng dụng di động không?',
    a: 'Có. Bạn có thể dán nguyên đoạn văn bản sao chép từ ứng dụng TikTok (bao gồm vt.tiktok.com, vm.tiktok.com hoặc tiktok.com/t/...), công cụ tự động tách đúng URL.',
  },
  {
    q: 'Có thể tải bài đăng dạng trượt ảnh (TikTok Slideshow) và nhạc nền không?',
    a: 'Có. Với bài đăng dạng ảnh, TikClean cho phép xem từng ảnh, tải lẻ từng ảnh JPG gốc, tải 1 chạm toàn bộ ảnh dạng tệp .ZIP ngay trên trình duyệt, hoặc ghép tất cả ảnh cùng nhạc nền gốc thành video MP4 Full HD 1080p.',
  },
  {
    q: 'Độ phân giải video tải xuống tối đa là bao nhiêu?',
    a: 'TikClean hỗ trợ tải video tối đa Full HD 1080p theo luồng gốc của TikTok. Công cụ không nâng cấp độ phân giải lên 2K hoặc 4K.',
  },
  {
    q: 'Lịch sử video đã tải được lưu ở đâu?',
    a: 'Toàn bộ lịch sử chỉ được lưu cục bộ trong trình duyệt của bạn (localStorage) để tiện mở lại. Bạn có thể xóa từng mục hoặc xóa toàn bộ bất cứ lúc nào.',
  },
];

export function GuideAndFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <>
      <section
        id="guide"
        aria-label="Hướng dẫn sử dụng và câu hỏi thường gặp"
        className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 border-t border-white/[0.06]"
      >
        <div className="mx-auto max-w-5xl">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#f5f7fa]">
              Quy trình 3 bước tải video sạch logo
            </h2>
            <p className="mt-2 text-sm text-[#949ba8] leading-relaxed">
              Hoạt động trực tiếp trên trình duyệt máy tính và điện thoại, không cần cài đặt phần mềm hay đăng nhập tài khoản.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="studio-surface-subtle rounded-2xl p-6 hover:border-white/[0.12] transition-colors"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#ff2e54]/25 bg-[#ff2e54]/10 font-mono text-xs font-semibold text-[#ff5c7a] tabular-nums">
                  {step.number}
                </span>
                <h3 className="mt-4 font-display text-base sm:text-lg font-bold tracking-[-0.02em] text-[#f5f7fa]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-[#949ba8] leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-16">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#f5f7fa]">
              Câu hỏi thường gặp
            </h2>
            <div className="mt-6 studio-surface-subtle rounded-3xl divide-y divide-white/[0.06] overflow-hidden">
              {FAQS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-4.5 text-left text-sm font-semibold text-[#e6e9f0] hover:bg-white/[0.025] transition-colors cursor-pointer"
                    >
                      <span className="leading-snug">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#7a8190] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#ff2e54]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen ? (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="px-6 pb-5 text-sm text-[#949ba8] leading-relaxed">
                            {item.a}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] bg-[#040507]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between pb-6 border-b border-white/[0.06]">
            <div className="flex items-center gap-3">
              <span className="font-display text-base font-bold text-[#f5f7fa] tracking-[-0.02em]">
                TikClean
              </span>
              <span aria-hidden="true" className="text-[#3a404d]">·</span>
              <span className="text-xs text-[#8a92a1]">
                Công cụ tải video TikTok không dính watermark
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#8a92a1]">
              <span className="text-[#5b6270]">Tác giả &amp; Bản quyền:</span>
              <span className="font-semibold text-[#e6e9f0]">Phan Trung Kiên</span>
              <span aria-hidden="true" className="text-[#3a404d]">·</span>
              <a
                href="mailto:phantrungkien216@gmail.com"
                className="inline-flex items-center gap-1.5 font-mono text-[#b5bcc9] hover:text-[#ff5c7a] transition-colors"
              >
                <Mail className="h-3.5 w-3.5 text-[#ff2e54]" aria-hidden="true" />
                <span>phantrungkien216@gmail.com</span>
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col gap-3 text-xs text-[#5b6270] sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} TikClean. Toàn bộ bản quyền hệ thống và mã nguồn thuộc về{' '}
              <strong className="font-semibold text-[#b5bcc9]">Phan Trung Kiên</strong>.
            </p>
            <p>
              Chỉ sử dụng cho mục đích cá nhân và tôn trọng quyền tác giả của nhà sáng tạo nội dung TikTok.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
