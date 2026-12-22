// ویدئوهای آموزشی کوتاه صفحهٔ «دوره‌های غیرحضوری».
//
// فهرست از خود صفحه می‌آید (همان کوئری برای دادهٔ ساختاریافته هم استفاده می‌شود).
// نکتهٔ مهم: در آن کوئری کپشن عمداً انتخاب نمی‌شود؛ کپشن فقط برای انتشار در
// کانال‌های پیام‌رسان است و نباید هیچ مسیری آن را به HTML سایت برساند.
export default function LearningVideos({ heading, videos = [] }) {
  if (!videos.length) return null;

  return (
    <section className="lv-row" aria-labelledby="lv-row-title">
      <div className="lv-row__head">
        <h2 id="lv-row-title" className="subheading">{heading}</h2>
      </div>
      <div className="lv-row__track">
        {videos.map((video) => (
          <figure className="lv-card" key={video.id}>
            <div className="lv-card__frame">
              <video
                className="lv-card__video"
                src={video.videoUrl}
                poster={video.coverUrl || undefined}
                controls
                preload="metadata"
                playsInline
              />
            </div>
            <figcaption className="lv-card__title">{video.title}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
