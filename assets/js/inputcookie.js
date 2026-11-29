"use strict";

(function () {
    const COOKIE_PREFIX = "bldinput_";
    const COOKIE_DAYS = 365;
    const timers = new WeakMap();

    function getInputCookie(name) {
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

    function setInputCookie(name, value) {
        const d = new Date();
        d.setTime(d.getTime() + COOKIE_DAYS * 24 * 60 * 60 * 1000);
        document.cookie = name + "=" + encodeURIComponent(value) +
            ";expires=" + d.toUTCString() + ";path=/;SameSite=Lax";
    }

    function isSavable(el) {
        return el.id !== "" && !el.readOnly && !el.disabled && !el.hasAttribute("data-no-cookie");
    }

    function cookieName(el) {
        return COOKIE_PREFIX + el.id;
    }

    function persist(el) {
        if (isSavable(el)) {
            setInputCookie(cookieName(el), el.value);
        }
    }

    function controls() {
        return Array.prototype.slice
            .call(document.querySelectorAll('input[type="text"], select'))
            .filter(isSavable);
    }

    function setSelectValue(select, value) {
        for (let i = 0; i < select.options.length; i++) {
            if (select.options[i].value === value) {
                select.value = value;
                return true;
            }
        }
        return false;
    }

    function applyToControl(el, value) {
        if (el.tagName === "SELECT") {
            setSelectValue(el, value);
        } else {
            el.value = value;
        }
    }

    function schedulePersist(el) {
        clearTimeout(timers.get(el));
        timers.set(el, setTimeout(function () {
            persist(el);
        }, 300));
    }

    function init() {
        controls().forEach(function (el) {
            const saved = getInputCookie(cookieName(el));
            if (saved !== null) {
                applyToControl(el, saved);
            }
            if (el.tagName === "SELECT") {
                el.addEventListener("change", function () {
                    persist(el);
                });
            } else {
                el.addEventListener("input", function () {
                    schedulePersist(el);
                });
                el.addEventListener("change", function () {
                    persist(el);
                });
            }
        });
    }

    init();
})();
