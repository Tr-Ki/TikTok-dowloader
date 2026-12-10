import { ChevronDown } from 'lucide-react';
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
        className="mx-auto max-w-6xl px-4 py-12 sm:px-6 border-t border-slate-200"
      >
        <div className="mx-auto max-w-5xl">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Quy trình 3 bước tải video sạch logo
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Hoạt động trực tiếp trên trình duyệt máy tính và điện thoại, không cần cài đặt ứng dụng hay đăng nhập tài khoản.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="border-t border-slate-200 pt-5"
              >
                <p className="font-mono text-sm font-semibold text-rose-600 tabular-nums">
                  {step.number}
                </p>
                <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-14">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Câu hỏi thường gặp
            </h2>
            <div className="mt-5 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {FAQS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen ? (
                      <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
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

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-slate-900">
              TikClean
            </span>
            <span aria-hidden="true">·</span>
            <span>Công cụ hỗ trợ tải video TikTok không watermark</span>
          </div>
          <p>
            Chỉ sử dụng cho mục đích lưu trữ cá nhân và tôn trọng bản quyền của nhà sáng tạo nội dung.
          </p>
        </div>
      </footer>
    </>
  );
}
