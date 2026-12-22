# ساخت Android برای دنیای اعداد

پروژهٔ فعلی با Capacitor 8.7.1 در پوشهٔ `android/` آماده شده است. این پوستهٔ بومی Android بازی Three.js را در WebView اجرا می‌کند. سورس بازی بازنویسی بومی Kotlin نشده است.

## پیش‌نیازها

- Node.js نسخهٔ 22 یا جدیدتر و pnpm
- JDK نسخهٔ 21
- Android Studio و Android SDK Platform 36، Build Tools و Platform Tools
- فضای کافی برای Gradle و ابزارهای Android

حداقل نسخهٔ Android در پروژه API 24 است. target و compile روی API 36 تنظیم شده‌اند. چهار مدل GLB در bundle قرار می‌گیرند تا همراهان سه‌بعدی هنگام اجرای آفلاین هم از فایل محلی خوانده شوند.

## ساخت APK آزمایشی

از ریشهٔ پروژه اجرا کنید:

```bash
pnpm install --frozen-lockfile
pnpm android:debug
```

Gradle wrapper در اولین بار ابزارهای لازم را دریافت می‌کند. APK آزمایشی باید در `android/app/build/outputs/apk/debug/app-debug.apk` قرار بگیرد. این APK با کلید debug سیستم ساخته می‌شود و برای انتشار فروشگاهی مناسب نیست.

## بازکردن در Android Studio

```bash
pnpm build
pnpm exec cap sync android
pnpm exec cap open android
```

پروژه را از پوشهٔ `android/` در Android Studio باز کنید. سپس SDK Platform 36 را نصب کنید و با دستگاه یا Emulator آزمایش کنید.

## ساخت AAB انتشار

فرمان موجود برای تولید bundle بدون پیکربندی کلید انتشار:

```bash
pnpm android:aab:unsigned
```

Google Play برای انتشار به AAB امضاشده با کلید خصوصی انتشار نیاز دارد. کلید و رمز آن را در Git یا فایل‌های پروژه قرار ندهید. امضای انتشار باید در Android Studio یا secret manager محیط CI تنظیم شود. شناسهٔ فعلی برنامه `com.adadworld.numberworld` است؛ پیش از انتشار باید مالکیت و یکتایی شناسه تأیید شود.

## وضعیت محیط فعلی

فایل‌های وب و Gradle ساخته و همگام‌سازی شده‌اند، اما APK در این محیط تولید نشد. این Sandbox روی Linux ARM64 اجرا می‌شود و SDK رسمی Android در آن نصب نیست. Gradle نیز Java toolchain را در این محیط به‌عنوان compiler قابل‌استفاده تشخیص نداد. اجرای فرمان‌های بالا روی یک میزبان آمادهٔ Android Studio/JDK/SDK لازم است.

## منابع رسمی

- [Capacitor Android](https://capacitorjs.com/docs/android)
- [نصب Capacitor در پروژهٔ وب موجود](https://capacitorjs.com/docs/getting-started)
- [ساخت APK و App Bundle با Gradle](https://developer.android.com/build/building-cmdline)
