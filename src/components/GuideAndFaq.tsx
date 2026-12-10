import { ChevronDown, Mail } from 'lucide-react';
import { useState } from 'react';

const STEPS = [
  {
    number: '01.',
    title: 'Sao chép liên kết video TikTok',
    description:
      'Mở ứng dụng hoặc trang web TikTok, nhấn nút Chia sẻ (Share) tại video muốn lưu và chọn Sao chép liên kết. Hỗ trợ cả link ngắn vt.tiktok.com và vm.tiktok.com.',
  },
  {
    number: '02.',
    title: 'Dán liên kết và xử lý xóa watermark',
    description:
      'Dán thẳng vào ô nhập liệu (kể cả khi có kèm văn bản giới thiệu của TikTok). Hệ thống tự lọc URL, phân tích luồng video gốc sạch logo và hiển thị trình phát xem trước.',
  },
  {
    number: '03.',
    title: 'Chọn bản H.264, HD 1080p hoặc MP3',
    description:
      'Nhấn nút tải bản H.264 để phát mượt trên mọi máy Windows, macOS và điện thoại, chọn bản 1080p gốc (HEVC) nếu cần độ phân giải cao nhất, hoặc tách nhạc MP3.',
  },
];

const FAQS = [
  {
    q: 'Tại sao mở video tải về trên Windows bị báo thiếu codec 0xc00d5212 hoặc chỉ nghe tiếng không thấy hình?',
    a: 'Một số video 1080p gốc của TikTok dùng chuẩn nén HEVC (H.265) mà trình phát mặc định trên Windows không cài sẵn (thường đòi mua HEVC Video Extensions 0.99 USD). TikClean tự động nhận diện điều này và đưa bản MP4 chuẩn H.264 (nút màu đỏ) lên đầu để bạn mở xem ngay có đủ cả hình lẫn tiếng trên mọi máy Windows, hoặc bạn có thể mở bản 1080p HEVC bằng VLC / PotPlayer.',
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
    a: 'Có. Với bài đăng dạng ảnh, TikClean hiển thị trình xem từng ảnh và cho phép tải từng ảnh JPG gốc cùng tệp âm thanh MP3 đi kèm.',
  },
  {
    q: 'Tại sao khi triển khai lên Vercel Serverless lại không có tùy chọn 2K và 4K?',
    a: 'TikTok vốn chỉ phân phối video tối đa Full HD 1080p hoặc SD 576p. Tùy chọn 2K và 4K là tính năng nâng nét chất lượng cao (Lanczos upscale) trực tiếp trên máy chủ bằng thư viện FFmpeg. Môi trường serverless mặc định của Vercel không tích hợp sẵn FFmpeg, nên hệ thống sẽ tự động nhận diện và ẩn 2K/4K để tránh lỗi xử lý timeout. Khi triển khai trên máy chủ VPS, Docker, Render, Railway hoặc máy chủ có cài đặt FFmpeg, các tùy chọn 2K và 4K sẽ tự động hiển thị đầy đủ.',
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
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 border-t border-white/5"
      >
        <div className="mx-auto max-w-5xl">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Quy trình 3 bước tải video sạch logo
            </h2>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Hoạt động trực tiếp trên trình duyệt máy tính và điện thoại, không cần cài đặt ứng dụng hay đăng nhập tài khoản.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="border-t border-white/10 pt-6"
              >
                <p className="font-mono text-sm font-semibold text-rose-400 tabular-nums">
                  {step.number}
                </p>
                <h3 className="mt-2.5 font-display text-lg font-semibold text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-16">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Câu hỏi thường gặp
            </h2>
            <div className="mt-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-2xl shadow-black/40 divide-y divide-white/5 overflow-hidden">
              {FAQS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-4.5 text-left text-sm font-semibold text-slate-200 hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <span className="leading-snug">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-rose-400' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen ? (
                      <div className="px-6 pb-5 text-sm text-slate-300 leading-relaxed">
                        {item.a}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/8 bg-[#070a12]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between pb-6 border-b border-white/5">
            <div className="flex items-center gap-3">
              <span className="font-display text-base font-bold text-white tracking-tight">
                TikClean
              </span>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <span className="text-xs text-slate-400">
                Công cụ tải video TikTok không dính watermark
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-400">
              <span className="text-slate-500">Tác giả &amp; Bản quyền:</span>
              <span className="font-semibold text-slate-200">Phan Trung Kiên</span>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <a
                href="mailto:phantrungkien216@gmail.com"
                className="inline-flex items-center gap-1.5 font-mono text-slate-300 hover:text-rose-400 transition-colors"
              >
                <Mail className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                <span>Gmail: phantrungkien216@gmail.com</span>
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} TikClean. Toàn bộ bản quyền hệ thống và mã nguồn thuộc về{' '}
              <strong className="font-semibold text-slate-300">Phan Trung Kiên</strong> (Gmail: phantrungkien216@gmail.com).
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
