package com.example.shop.common;

import org.springframework.security.core.context.SecurityContextHolder;

/** 取得目前登入使用者 ID 的唯一入口。 */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static long id() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return Long.parseLong(auth.getName());
    }
}
