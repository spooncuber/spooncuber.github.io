"use strict";

(function () {
    const COOKIE_PREFIX = "bldinput_";
    const COOKIE_DAYS = 365;

    function getCookie(name) {
        const cookies = document.cookie ? document.cookie.split(";") : [];
        for (let i = 0; i < cookies.length; i++) {
            const part = cookies[i].trim();
            if (part.indexOf(name + "=") === 0) {
                try {
                    return decodeURIComponent(part.substring(name.length + 1));
                } catch (error) {
                    return null;
                }
            }
        }
        return null;
    }

    function setCookie(name, value) {
        const d = new Date();
        d.setTime(d.getTime() + COOKIE_DAYS * 24 * 60 * 60 * 1000);
        document.cookie = name + "=" + encodeURIComponent(value) +
            ";expires=" + d.toUTCString() + ";path=/;SameSite=Lax";
    }

    function deleteCookie(name) {
        document.cookie = name + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax";
    }

    function fields() {
        return Array.prototype.slice.call(document.querySelectorAll("[data-cookie-key]"));
    }

    function cookieName(el) {
        return COOKIE_PREFIX + el.getAttribute("data-cookie-key");
    }

    function applyValue(el, value) {
        if (el.tagName === "SELECT") {
            for (let i = 0; i < el.options.length; i++) {
                if (el.options[i].value === value) {
                    el.value = value;
                    return;
                }
            }
        } else {
            el.value = value;
        }
    }

    function restore() {
        fields().forEach(function (el) {
            const saved = getCookie(cookieName(el));
            if (saved !== null) {
                applyValue(el, saved);
            }
        });
    }

    function save() {
        fields().forEach(function (el) {
            setCookie(cookieName(el), el.value);
        });
        showStatus("已保存，打开或刷新训练页面后生效。", "#1a7f37");
    }

    function reset() {
        if (!confirm("确认恢复默认值吗？所有已保存的设置将被清除。")) {
            return;
        }
        fields().forEach(function (el) {
            deleteCookie(cookieName(el));
            if (el.tagName === "SELECT") {
                applyValue(el, el.getAttribute("data-default") || "");
            } else {
                el.value = el.defaultValue;
            }
        });
        showStatus("已恢复默认值。", "#1a7f37");
    }

    function showStatus(text, color) {
        const status = document.getElementById("cookiestatus");
        if (status) {
            status.textContent = text;
            status.style.color = color;
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        restore();
        const saveBtn = document.getElementById("cookiesave");
        const resetBtn = document.getElementById("cookiereset");
        if (saveBtn) {
            saveBtn.addEventListener("click", save);
        }
        if (resetBtn) {
            resetBtn.addEventListener("click", reset);
        }
    });
})();
