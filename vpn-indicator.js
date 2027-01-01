/*
 * vpn-indicator.js
 * Lampa plugin: shows a "VPN" badge in the top-right corner of the screen
 * when the detected country is not Russia (RU).
 * Version: 1.0.0
 */

(function () {
    'use strict';

    // Защита от повторной загрузки
    if (typeof window === 'undefined') {
        return;
    }
    if (window.__vpn_indicator_loaded) {
        return;
    }
    window.__vpn_indicator_loaded = true;

    var VERSION = '1.0.0';
    var TAG = 'VPN Indicator';

    // CSS плашки (инжектится один раз в <head>)
    var CSS_TEXT = [
        '.vpn-indicator {',
        '  position: fixed;',
        '  top: 10px;',
        '  right: 10px;',
        '  z-index: 99999;',
        '  padding: 4px 10px;',
        '  border-radius: 6px;',
        '  background: rgba(0, 0, 0, 0.55);',
        '  color: #fff;',
        '  font-size: 12px;',
        '  font-weight: bold;',
        '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
        '  letter-spacing: 0.5px;',
        '  pointer-events: none;',
        '  user-select: none;',
        '  transition: opacity 0.3s;',
        '}'
    ].join('\n');

    var badge = null;
    var badgeVisible = false;
    var requestSeq = 0;

    function log() {
        var parts = [];
        for (var i = 0; i < arguments.length; i++) {
            parts.push(String(arguments[i]));
        }
        console.log('[VPNIndicator]', parts.join(' '));
    }

    // ---------- HTTP GET JSON (без внешних библиотек) ----------

    function httpGetJson(url, callback) {
        var xhr = new XMLHttpRequest();
        var settled = false;

        function finish(err, data) {
            if (settled) {
                return;
            }
            settled = true;
            if (typeof callback === 'function') {
                callback(err, data);
            }
        }

        try {
            xhr.open('GET', url, true);
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) {
                    return;
                }
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        var data = JSON.parse(xhr.responseText);
                        finish(null, data);
                    } catch (e) {
                        finish(e, null);
                    }
                } else {
                    finish(new Error('HTTP ' + xhr.status), null);
                }
            };
            xhr.onerror = function () {
                finish(new Error('network error'), null);
            };
            xhr.send();
        } catch (e) {
            finish(e, null);
        }
    }

    // ---------- Определение IP ----------

    function getIp(onResult) {
        httpGetJson('https://api.ipify.org/?format=json', function (err, data) {
            if (!err && data && typeof data.ip === 'string' && data.ip.length > 0) {
                if (typeof onResult === 'function') {
                    onResult(data.ip);
                }
                return;
            }
            httpGetJson('https://ipinfo.io/json', function (err2, data2) {
                if (!err2 && data2 && typeof data2.ip === 'string' && data2.ip.length > 0) {
                    if (typeof onResult === 'function') {
                        onResult(data2.ip);
                    }
                    return;
                }
                if (typeof onResult === 'function') {
                    onResult(null);
                }
            });
        });
    }

    // ---------- Определение страны по IP ----------

    function getCountry(ip, onResult) {
        log('Запрос страны для IP ' + ip);
        httpGetJson('https://ipinfo.io/json', function (err, data) {
            if (!err && data && typeof data.country === 'string' && data.country.length > 0) {
                if (typeof onResult === 'function') {
                    onResult(data.country);
                }
                return;
            }
            httpGetJson('https://ipapi.co/json', function (err2, data2) {
                if (!err2 && data2 && typeof data2.country === 'string' && data2.country.length > 0) {
                    if (typeof onResult === 'function') {
                        onResult(data2.country);
                    }
                    return;
                }
                if (typeof onResult === 'function') {
                    onResult(null);
                }
            });
        });
    }

    // ---------- Плашка ----------

    function getBadge() {
        if (badge) {
            return badge;
        }
        var div = document.createElement('div');
        div.id = 'vpn-indicator-badge';
        div.className = 'vpn-indicator';
        div.textContent = 'VPN';
        div.style.display = 'none';
        var parent = document.body || document.documentElement;
        if (parent) {
            parent.appendChild(div);
        }
        badge = div;
        return badge;
    }

    function showBadge() {
        if (badgeVisible) {
            return;
        }
        badgeVisible = true;
        var div = getBadge();
        div.style.display = 'block';
        log('показан индикатор VPN');
    }

    function hideBadge() {
        if (!badgeVisible) {
            return;
        }
        badgeVisible = false;
        if (badge) {
            badge.style.display = 'none';
        }
        log('скрыт индикатор VPN');
    }

    // ---------- Проверка статуса VPN ----------

    function isPluginEnabled() {
        try {
            if (typeof Lampa !== 'undefined' && Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                return Lampa.Storage.get('vpn_indicator_enabled', true) !== false;
            }
        } catch (e) {
            // Lampa недоступен — считаем плагин включённым
        }
        return true;
    }

    function check() {
        if (!isPluginEnabled()) {
            hideBadge();
            return;
        }
        var seq = ++requestSeq;
        getIp(function (ip) {
            if (seq !== requestSeq) {
                return;
            }
            if (!ip) {
                hideBadge();
                log('IP не определён');
                return;
            }
            log('IP определён: ' + ip);
            getCountry(ip, function (country) {
                if (seq !== requestSeq) {
                    return;
                }
                if (!country) {
                    hideBadge();
                    log('страна не определена');
                    return;
                }
                log('страна определена: ' + country);
                if (country.toUpperCase() !== 'RU') {
                    showBadge();
                } else {
                    hideBadge();
                }
            });
        });
    }

    // ---------- CSS ----------

    function injectCss() {
        if (document.getElementById('vpn-indicator-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = 'vpn-indicator-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS_TEXT));
        var head = document.getElementsByTagName('head')[0];
        if (!head) {
            head = document.documentElement;
        }
        if (head) {
            head.appendChild(style);
        }
    }

    // ---------- Запуск ----------

    function start() {
        log('запуск плагина VPN Indicator v' + VERSION);
        if (!isPluginEnabled()) {
            log('плагин VPN Indicator отключён');
            return;
        }
        try {
            injectCss();
        } catch (e) {
            log('ошибка инжекта CSS: ' + (e && e.message ? e.message : String(e)));
        }
        // создаём скрытый div (без показа)
        getBadge();
        check();
        if (typeof setInterval === 'function') {
            setInterval(check, 60000);
        }
    }

    // ---------- onReady ----------

    function onReady(startFn) {
        var launched = false;
        var timer = null;

        function launch() {
            if (launched) {
                return;
            }
            launched = true;
            if (timer) {
                clearInterval(timer);
                timer = null;
            }
            if (typeof startFn === 'function') {
                startFn();
            }
        }

        if (typeof window !== 'undefined' && window.appready) {
            launch();
            return;
        }

        if (typeof Lampa !== 'undefined' && Lampa && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            try {
                Lampa.Listener.follow('app', launch);
            } catch (e) {
                // игнорируем, ниже проверим window.appready
            }
        }

        if (typeof window !== 'undefined') {
            timer = setInterval(function () {
                if (window.appready) {
                    launch();
                }
            }, 200);
        } else {
            launch();
        }
    }

    log('плагин ' + TAG + ' v' + VERSION + ' загружен');
    onReady(start);
})();
