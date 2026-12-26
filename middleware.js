// 下載時間閘門：2026-12-27 06:00（台灣時間 UTC+8）前，直接下載 APK 網址一律導回安裝頁。
// 目前依使用者要求暫時永久開放；要恢復時間閘門時，把下面註解的 gate 邏輯改回來。
export default function middleware(request) {
  // 永久開放：不攔截 APK 下載
  return;
  // const openAt = new Date("2026-12-27T06:00:00+08:00").getTime();
  // if (Date.now() < openAt) {
  //   return Response.redirect(new URL("/download.html", request.url), 307);
  // }
}

export const config = {
  matcher: ["/xizhi-anonymous.apk", "/xizhi-anonymous-:path*.apk"],
};
