package com.example.shop.common;

import org.springframework.http.HttpStatus;

/** 預期內的業務錯誤；由 {@link ApiExceptionHandler} 轉成 4xx 與錯誤代碼。 */
public class BusinessException extends RuntimeException {

    private final HttpStatus status;
    private final ErrorCode code;

    public BusinessException(HttpStatus status, ErrorCode code) {
        super(code.name());
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() {
        return status;
    }

    public ErrorCode code() {
        return code;
    }
}
