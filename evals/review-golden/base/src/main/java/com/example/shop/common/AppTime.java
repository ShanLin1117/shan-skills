package com.example.shop.common;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** 專案唯一的時間來源：固定 Asia/Taipei，測試可替換 {@link Clock}。 */
public final class AppTime {

    private static final ZoneId ZONE = ZoneId.of("Asia/Taipei");
    private static Clock clock = Clock.system(ZONE);

    private AppTime() {
    }

    public static LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    static void useClock(Clock testClock) {
        clock = testClock;
    }
}
