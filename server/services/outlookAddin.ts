import type {
  ConditionalPlaceholder,
  DirectoryUser,
  SignatureRule,
  Tenant,
} from '../../src/types/models.ts';
import { htmlToPlainText } from '../engine/htmlToPlainText.ts';
import { resolvePlaceholders } from '../engine/placeholderEngine.ts';
import { evaluateRules } from '../engine/ruleEngine.ts';
import { filterRulesForTenant, userBelongsToTenant } from './tenantIsolation.ts';

export const OUTLOOK_ADDIN_MANIFEST_VERSION = '1.0.5.0';

const ADDIN_ICON_PNG_BASE64: Record<'16' | '25' | '32' | '48' | '80', string> = {
  '16': 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIklEQVR4nGPg5hP5TwlmABGqya/JwqMGjBowagC1DaAEAwAdPSW3i5RAjgAAAABJRU5ErkJggg==',
  '25': 'iVBORw0KGgoAAAANSUhEUgAAABkAAAAZCAYAAADE6YVjAAAAL0lEQVR4nGPg5hP5T2vMQFdLVJNfUx2PWjJqyaglo5aMWjJqyaglI8QSurRWaIkBYtQOTou3os0AAAAASUVORK5CYII=',
  '32': 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAOklEQVR4nO3OoQ0AIBAEwfckKFqgMsqnCAhVHGLErp5qfZxk9TbXjgQAAAAAAAAAAAAAAAAA8A8g2QWmZyqg3k9AUAAAAABJRU5ErkJggg==',
  '48': 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAAXUlEQVR4nO3PsQmAUBTAwN8LVq7gZI7vELqEcDxJcX2ytv14Jls64LOB87pHaUBrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtA+9/AVOMHXsw0Lo0H1EQwAAAAAElFTkSuQmCC',
  '80': 'iVBORw0KGgoAAAANSUhEUgAAAFAAAABQCAYAAACOEfKtAAAAo0lEQVR4nO3QMQ2AUBTAwL+TMGEBZchHBAQLb6LJDa2AW9t+PJq3vp3XrUEAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxAgwHQAAQJMBxDgTwA17wUjdZMO+wwLsQAAAABJRU5ErkJggg==',
};

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function getAddinIconPngBytes(size: '16' | '25' | '32' | '48' | '80'): Uint8Array {
  const b64 = ADDIN_ICON_PNG_BASE64[size] ?? ADDIN_ICON_PNG_BASE64['80'];
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateOutlookWellKnownJson(baseUrl: string): { allowed: string[] } {
  const cleanBase = baseUrl.replace(/\/$/, '');
  return {
    allowed: [`${cleanBase}/outlook-addin/autorun.js`],
  };
}

export function generateOutlookManifestXml(
  baseUrl: string,
  tenant: Tenant,
  opts?: { sideloadTest?: boolean }
): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const providerName = escapeXml(`${tenant.name} - Signatures Studio`);
  const appId = opts?.sideloadTest
    ? '9f3a7b2c-6e33-4a8d-b3d2-882b9f458802'
    : '8e2f6e1a-5d22-4f9c-b2c1-991a8f347701';
  const displayName = opts?.sideloadTest ? 'ZedTwo Signatures (Mobile Test)' : 'ZedTwo Signatures Add-in';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp
  xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0"
  xsi:type="MailApp">
  <Id>${appId}</Id>
  <Version>${OUTLOOK_ADDIN_MANIFEST_VERSION}</Version>
  <ProviderName>${providerName}</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="${displayName}" />
  <Description DefaultValue="Automatically inserts company-managed ZedTwo email signatures when composing new emails and replies." />
  <IconUrl DefaultValue="${cleanBase}/outlook-addin/icon-80.png" />
  <HighResolutionIconUrl DefaultValue="${cleanBase}/outlook-addin/icon-80.png" />
  <SupportUrl DefaultValue="${cleanBase}" />
  <AppDomains>
    <AppDomain>${cleanBase}</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Mailbox" />
  </Hosts>
  <Requirements>
    <Sets>
      <Set Name="Mailbox" MinVersion="1.1" />
    </Sets>
  </Requirements>
  <FormSettings>
    <Form xsi:type="ItemRead">
      <DesktopSettings>
        <SourceLocation DefaultValue="${cleanBase}/outlook-addin/taskpane" />
        <RequestedHeight>250</RequestedHeight>
      </DesktopSettings>
    </Form>
  </FormSettings>
  <Permissions>ReadWriteItem</Permissions>
  <Rule xsi:type="RuleCollection" Mode="Or">
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Read" />
  </Rule>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides/1.1" xsi:type="VersionOverridesV1_1">
      <Requirements>
        <bt:Sets DefaultMinVersion="1.5">
          <bt:Set Name="Mailbox" />
        </bt:Sets>
      </Requirements>
      <Hosts>
        <Host xsi:type="MailHost">
          <Runtimes>
            <Runtime resid="WebViewRuntime.Url">
              <Override type="javascript" resid="JSRuntime.Url" />
            </Runtime>
          </Runtimes>
          <DesktopFormFactor>
            <FunctionFile resid="WebViewRuntime.Url" />
            <ExtensionPoint xsi:type="MessageComposeCommandSurface">
              <OfficeTab id="TabDefault">
                <Group id="msgComposeGroup">
                  <Label resid="GroupLabel" />
                  <Control xsi:type="Button" id="msgComposeOpenPaneButton">
                    <Label resid="TaskpaneButton.Label" />
                    <Supertip>
                      <Title resid="TaskpaneButton.Label" />
                      <Description resid="TaskpaneButton.Tooltip" />
                    </Supertip>
                    <Icon>
                      <bt:Image size="16" resid="Icon.16x16" />
                      <bt:Image size="32" resid="Icon.32x32" />
                      <bt:Image size="80" resid="Icon.80x80" />
                    </Icon>
                    <Action xsi:type="ShowTaskpane">
                      <SourceLocation resid="Taskpane.Url" />
                    </Action>
                  </Control>
                </Group>
              </OfficeTab>
            </ExtensionPoint>
            <ExtensionPoint xsi:type="LaunchEvent">
              <LaunchEvents>
                <LaunchEvent Type="OnNewMessageCompose" FunctionName="onNewMessageComposeHandler" />
                <LaunchEvent Type="OnMessageRecipientsChanged" FunctionName="onRecipientsChangedHandler" />
                <LaunchEvent Type="OnMessageFromChanged" FunctionName="onFromChangedHandler" />
              </LaunchEvents>
              <SourceLocation resid="WebViewRuntime.Url" />
            </ExtensionPoint>
          </DesktopFormFactor>
          <MobileFormFactor>
            <ExtensionPoint xsi:type="MobileMessageReadCommandSurface">
              <Group id="mobileMsgRead">
                <Label resid="GroupLabel" />
                <Control xsi:type="MobileButton" id="MobileTaskPaneBtn">
                  <Label resid="TaskpaneButton.Label" />
                  <Icon xsi:type="bt:MobileIconList">
                    <bt:Image size="25" scale="1" resid="Icon.25x25" />
                    <bt:Image size="25" scale="2" resid="Icon.25x25" />
                    <bt:Image size="25" scale="3" resid="Icon.25x25" />
                    <bt:Image size="32" scale="1" resid="Icon.32x32" />
                    <bt:Image size="32" scale="2" resid="Icon.32x32" />
                    <bt:Image size="32" scale="3" resid="Icon.32x32" />
                    <bt:Image size="48" scale="1" resid="Icon.48x48" />
                    <bt:Image size="48" scale="2" resid="Icon.48x48" />
                    <bt:Image size="48" scale="3" resid="Icon.48x48" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <SourceLocation resid="Taskpane.Url" />
                  </Action>
                </Control>
              </Group>
            </ExtensionPoint>
            <ExtensionPoint xsi:type="LaunchEvent">
              <LaunchEvents>
                <LaunchEvent Type="OnNewMessageCompose" FunctionName="onNewMessageComposeHandler" />
              </LaunchEvents>
              <SourceLocation resid="WebViewRuntime.Url" />
            </ExtensionPoint>
          </MobileFormFactor>
        </Host>
      </Hosts>
      <Resources>
        <bt:Images>
          <bt:Image id="Icon.16x16" DefaultValue="${cleanBase}/outlook-addin/icon-16.png" />
          <bt:Image id="Icon.25x25" DefaultValue="${cleanBase}/outlook-addin/icon-25.png" />
          <bt:Image id="Icon.32x32" DefaultValue="${cleanBase}/outlook-addin/icon-32.png" />
          <bt:Image id="Icon.48x48" DefaultValue="${cleanBase}/outlook-addin/icon-48.png" />
          <bt:Image id="Icon.80x80" DefaultValue="${cleanBase}/outlook-addin/icon-80.png" />
        </bt:Images>
        <bt:Urls>
          <bt:Url id="WebViewRuntime.Url" DefaultValue="${cleanBase}/outlook-addin/commands.html" />
          <bt:Url id="JSRuntime.Url" DefaultValue="${cleanBase}/outlook-addin/autorun.js" />
          <bt:Url id="Taskpane.Url" DefaultValue="${cleanBase}/outlook-addin/taskpane" />
        </bt:Urls>
        <bt:ShortStrings>
          <bt:String id="GroupLabel" DefaultValue="ZedTwo Signatures" />
          <bt:String id="TaskpaneButton.Label" DefaultValue="Email Signatures" />
        </bt:ShortStrings>
        <bt:LongStrings>
          <bt:String id="TaskpaneButton.Tooltip" DefaultValue="Preview, choose, or re-insert your personalized ZedTwo signature." />
        </bt:LongStrings>
      </Resources>
    </VersionOverrides>
  </VersionOverrides>
</OfficeApp>`;
}

export function renderOutlookCommandsHtml(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=Edge" />
  <title>ZedTwo Signatures — Event Runtime</title>
  <script type="text/javascript">
    (function () {
      try {
        var x = new XMLHttpRequest();
        x.open('POST', ${JSON.stringify(cleanBase + '/api/outlook-addin/telemetry')}, true);
        x.setRequestHeader('Content-Type', 'application/json');
        x.send(JSON.stringify({ stage: 'commands_html_boot', platform: (typeof navigator !== 'undefined' && navigator.platform) || '', detail: 'commands.html script booted' }));
      } catch (e) {}
    })();
  </script>
  <script type="text/javascript" src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script>
  <script type="text/javascript" src="${cleanBase}/outlook-addin/autorun.js?_v=${Date.now()}"></script>
</head>
<body></body>
</html>`;
}

export function renderOutlookAutorunJs(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  return `(function () {
  var BASE = ${JSON.stringify(cleanBase)};
  var MANIFEST_VERSION = ${JSON.stringify(OUTLOOK_ADDIN_MANIFEST_VERSION)};

  function normalizeAddressList(rawList) {
    if (!Array.isArray(rawList)) return [];
    var out = [];
    for (var i = 0; i < rawList.length; i++) {
      var entry = rawList[i];
      if (!entry) continue;
      if (typeof entry === 'string') out.push(entry);
      else if (entry.emailAddress) out.push(entry.emailAddress);
    }
    return out;
  }

  function withTimeout(ms, fallbackValue, fn) {
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      fn.__resolve(fallbackValue);
    }, ms);
    return function (cb) {
      fn.__resolve = function (val) {
        clearTimeout(timer);
        cb(val);
      };
      try {
        fn(function (val) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cb(val);
        });
      } catch (e) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          cb(fallbackValue);
        }
      }
    };
  }

  function getComposeRecipients(item, cb) {
    var emails = [];
    var pending = 0;
    function done() {
      pending -= 1;
      if (pending <= 0) cb(emails);
    }
    if (item.to && item.to.getAsync) pending += 1;
    if (item.cc && item.cc.getAsync) pending += 1;
    if (pending === 0) {
      cb(emails);
      return;
    }
    if (item.to && item.to.getAsync) {
      item.to.getAsync(function (res) {
        if (res && res.status === Office.AsyncResultStatus.Succeeded) {
          emails = emails.concat(normalizeAddressList(res.value));
        }
        done();
      });
    }
    if (item.cc && item.cc.getAsync) {
      item.cc.getAsync(function (res) {
        if (res && res.status === Office.AsyncResultStatus.Succeeded) {
          emails = emails.concat(normalizeAddressList(res.value));
        }
        done();
      });
    }
  }

  function getSenderEmail(item, cb) {
    var fallback =
      (Office.context &&
        Office.context.mailbox &&
        Office.context.mailbox.userProfile &&
        Office.context.mailbox.userProfile.emailAddress) ||
      '';
    if (item.from && item.from.getAsync) {
      item.from.getAsync(function (res) {
        if (
          res &&
          res.status === Office.AsyncResultStatus.Succeeded &&
          res.value &&
          res.value.emailAddress
        ) {
          cb(res.value.emailAddress);
        } else {
          cb(fallback);
        }
      });
    } else {
      cb(fallback);
    }
  }

  function getIsReply(item, cb) {
    if (item.getComposeTypeAsync) {
      item.getComposeTypeAsync(function (res) {
        if (res && res.status === Office.AsyncResultStatus.Succeeded && res.value) {
          var ct = res.value.composeType;
          cb(ct === 'reply' || ct === 'forward');
        } else {
          cb(false);
        }
      });
    } else {
      cb(false);
    }
  }

  function collectComposeContext(item, cb) {
    var fallbackEmail =
      (Office.context &&
        Office.context.mailbox &&
        Office.context.mailbox.userProfile &&
        Office.context.mailbox.userProfile.emailAddress) ||
      '';
    var state = { fromEmail: fallbackEmail, toEmails: [], isReply: false };
    var remaining = 3;
    function oneDone() {
      remaining -= 1;
      if (remaining <= 0) cb(state);
    }

    withTimeout(1200, fallbackEmail, function (done) {
      getSenderEmail(item, done);
    })(function (val) {
      state.fromEmail = val || fallbackEmail;
      oneDone();
    });

    withTimeout(1200, [], function (done) {
      getComposeRecipients(item, done);
    })(function (val) {
      state.toEmails = Array.isArray(val) ? val : [];
      oneDone();
    });

    withTimeout(1200, false, function (done) {
      getIsReply(item, done);
    })(function (val) {
      state.isReply = Boolean(val);
      oneDone();
    });
  }

  function postJson(url, payload, cb) {
    try {
      var xhr = new XMLHttpRequest();
      var sep = url.indexOf('?') === -1 ? '?' : '&';
      xhr.open('POST', url + sep + '_t=' + Date.now(), true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Cache-Control', 'no-cache, no-store');
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            cb(null, JSON.parse(xhr.responseText));
          } catch (e) {
            cb(e);
          }
        } else {
          cb(new Error('HTTP ' + xhr.status));
        }
      };
      xhr.onerror = function () {
        cb(new Error('Network error'));
      };
      xhr.send(JSON.stringify(payload));
    } catch (err) {
      cb(err);
    }
  }

  function reportDiag(stage, detail, onDone) {
    var doneCalled = false;
    function finish() {
      if (doneCalled) return;
      doneCalled = true;
      if (typeof onDone === 'function') onDone();
    }
    try {
      var diag = (typeof Office !== 'undefined' && Office.context && Office.context.diagnostics) || {};
      var timer = typeof onDone === 'function' ? setTimeout(finish, 250) : null;
      var xhr = new XMLHttpRequest();
      xhr.open('POST', BASE + '/api/outlook-addin/telemetry?_t=' + Date.now(), true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (timer) clearTimeout(timer);
          finish();
        }
      };
      xhr.onerror = function () {
        if (timer) clearTimeout(timer);
        finish();
      };
      xhr.send(
        JSON.stringify({
          stage: stage,
          platform: diag.platform || '',
          detail: detail || '',
        })
      );
    } catch (e) {
      finish();
    }
  }

  function getClientDiagnostics() {
    var diag = (typeof Office !== 'undefined' && Office.context && Office.context.diagnostics) || {};
    return {
      clientPlatform: diag.platform || '',
      clientVersion: diag.version || '',
      manifestVersion: MANIFEST_VERSION,
    };
  }

  function appendBodyFallback(item, html, done) {
    if (!item.body || !item.body.getAsync || !item.body.setAsync) {
      reportDiag('body_fallback_skipped', 'missing body.getAsync/setAsync', done);
      return;
    }
    item.body.getAsync(Office.CoercionType.Html, function (bodyRes) {
      var existing = (bodyRes && bodyRes.value) || '';
      var markerRe = /<!--zedtwo-sig-start-->[\\s\\S]*?<!--zedtwo-sig-end-->/gi;
      var divRe = /<div[^>]*class=["'][^"']*zedtwo-signature[^"']*["'][^>]*>[\\s\\S]*$/i;
      var nextBody = '';
      if (markerRe.test(existing)) {
        nextBody = existing.replace(markerRe, html);
      } else if (divRe.test(existing)) {
        nextBody = existing.replace(divRe, html);
      } else {
        nextBody = existing + '<br/>' + html;
      }
      item.body.setAsync(
        nextBody,
        { coercionType: Office.CoercionType.Html },
        function (setRes) {
          var status = (setRes && setRes.status) || 'done';
          var errMsg = (setRes && setRes.error && setRes.error.message) || '';
          reportDiag('body_fallback_applied', 'status=' + status + (errMsg ? ' err=' + errMsg : ''), done);
        }
      );
    });
  }

  function disableNativeIfNeeded(item, disableNative, next) {
    if (!disableNative || typeof item.disableClientSignatureAsync !== 'function') {
      next('unsupported');
      return;
    }
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      next('timeout');
    }, 600);
    try {
      item.disableClientSignatureAsync(function (res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        next((res && res.status) || 'ok');
      });
    } catch (e) {
      if (!done) {
        done = true;
        clearTimeout(timer);
        next('exception');
      }
    }
  }

  function runSignatureHandler(event, allowBodyFallback) {
    var completed = false;
    function completeOnce() {
      if (completed) return;
      completed = true;
      clearTimeout(safetyTimer);
      if (event && event.completed) {
        try {
          event.completed();
        } catch (e) {}
      }
    }
    var safetyTimer = setTimeout(function () {
      reportDiag('handler_timeout', 'safety timer 6500ms reached', completeOnce);
    }, 6500);

    try {
      var item = Office.context && Office.context.mailbox && Office.context.mailbox.item;
      if (!item || !item.body) {
        completeOnce();
        return;
      }

      var diag = getClientDiagnostics();
      reportDiag('handler_invoked', 'allowFallback=' + String(allowBodyFallback) + ',v=' + (diag.clientVersion || ''));
      collectComposeContext(item, function (ctx) {
        postJson(
          BASE + '/api/outlook-addin/compose-signature',
          {
            fromEmail: ctx.fromEmail,
            toEmails: ctx.toEmails,
            isReply: ctx.isReply,
            clientPlatform: diag.clientPlatform,
            clientVersion: diag.clientVersion,
            manifestVersion: diag.manifestVersion,
          },
          function (err, data) {
            if (err || !data) {
              reportDiag('compose_fetch_error', err ? String(err.message || err) : 'empty', completeOnce);
              return;
            }
            disableNativeIfNeeded(item, data.disableNative, function (disableStatus) {
              if (!data.insert || !data.html) {
                reportDiag('compose_skip', data.reason || 'insert=false', completeOnce);
                return;
              }
              var revTag = 'rev=' + (data.ruleEditedAt || '') + ' len=' + data.html.length + ' disable=' + disableStatus;
              if (typeof item.body.setSignatureAsync === 'function') {
                var sigSettled = false;
                var sigTimer = setTimeout(function () {
                  if (sigSettled) return;
                  sigSettled = true;
                  reportDiag('setSignature_failed_fallback', 'timeout 2500ms ' + revTag, function () {
                    if (allowBodyFallback) {
                      appendBodyFallback(item, data.html, completeOnce);
                    } else {
                      completeOnce();
                    }
                  });
                }, 2500);
                item.body.setSignatureAsync(
                  data.html,
                  { coercionType: Office.CoercionType.Html },
                  function (sigRes) {
                    if (sigSettled) return;
                    sigSettled = true;
                    clearTimeout(sigTimer);
                    if (
                      sigRes &&
                      sigRes.status === Office.AsyncResultStatus.Failed
                    ) {
                      var errMsg = (sigRes.error && sigRes.error.message) || 'failed';
                      reportDiag('setSignature_failed_fallback', errMsg + ' ' + revTag, function () {
                        if (allowBodyFallback) {
                          appendBodyFallback(item, data.html, completeOnce);
                        } else {
                          completeOnce();
                        }
                      });
                    } else {
                      reportDiag('signature_applied', 'status=' + ((sigRes && sigRes.status) || 'done') + ' ' + revTag, completeOnce);
                    }
                  }
                );
              } else if (allowBodyFallback) {
                reportDiag('no_setSignatureAsync_fallback', 'calling setAsync ' + revTag, function () {
                  appendBodyFallback(item, data.html, completeOnce);
                });
              } else {
                completeOnce();
              }
            });
          }
        );
      });
    } catch (e) {
      reportDiag('handler_exception', e ? String(e.message || e) : 'unknown', completeOnce);
    }
  }

  function onNewMessageComposeHandler(event) {
    runSignatureHandler(event, true);
  }

  function onRecipientsChangedHandler(event) {
    runSignatureHandler(event, false);
  }

  function onFromChangedHandler(event) {
    runSignatureHandler(event, true);
  }

  function registerHandlers() {
    if (typeof self !== 'undefined') {
      self.onNewMessageComposeHandler = onNewMessageComposeHandler;
      self.onRecipientsChangedHandler = onRecipientsChangedHandler;
      self.onFromChangedHandler = onFromChangedHandler;
    }
    if (typeof window !== 'undefined') {
      window.onNewMessageComposeHandler = onNewMessageComposeHandler;
      window.onRecipientsChangedHandler = onRecipientsChangedHandler;
      window.onFromChangedHandler = onFromChangedHandler;
    }
    if (typeof globalThis !== 'undefined') {
      globalThis.onNewMessageComposeHandler = onNewMessageComposeHandler;
      globalThis.onRecipientsChangedHandler = onRecipientsChangedHandler;
      globalThis.onFromChangedHandler = onFromChangedHandler;
    }
    if (typeof Office !== 'undefined' && Office.actions && Office.actions.associate) {
      try {
        Office.actions.associate('onNewMessageComposeHandler', onNewMessageComposeHandler);
        Office.actions.associate('onRecipientsChangedHandler', onRecipientsChangedHandler);
        Office.actions.associate('onFromChangedHandler', onFromChangedHandler);
      } catch (e) {}
    }
  }

  registerHandlers();
  reportDiag('autorun_loaded', 'manifest=' + MANIFEST_VERSION);
  if (typeof Office !== 'undefined') {
    if (!Office.initialize) {
      Office.initialize = function () {
        registerHandlers();
      };
    }
    if (Office.onReady) {
      Office.onReady(function () {
        registerHandlers();
        reportDiag('office_onReady', 'manifest=' + MANIFEST_VERSION);
      });
    }
  }
})();
function onNewMessageComposeHandler(event) {
  if (typeof globalThis !== 'undefined' && globalThis.onNewMessageComposeHandler) {
    return globalThis.onNewMessageComposeHandler(event);
  }
}
function onRecipientsChangedHandler(event) {
  if (typeof globalThis !== 'undefined' && globalThis.onRecipientsChangedHandler) {
    return globalThis.onRecipientsChangedHandler(event);
  }
}
function onFromChangedHandler(event) {
  if (typeof globalThis !== 'undefined' && globalThis.onFromChangedHandler) {
    return globalThis.onFromChangedHandler(event);
  }
}
`;
}

export function renderOutlookTaskpaneHtml(baseUrl: string, isPreview = false): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const officeHeadScript = isPreview
    ? ''
    : '<script type="text/javascript" src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script>';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ZedTwo — Mail Client Add-in</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  ${officeHeadScript}
  <style>
    :root { color-scheme: light; }
    body { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; margin: 0; background: #F8FBF8; color: #0B0B0D; }
    header { background: #FFFFFF; color: #0B0B0D; padding: 12px 14px; border-bottom: 2px solid #192F60; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .brand { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.03em; color: #0B0B0D; white-space: nowrap; }
    .brand-dot { width: 8px; height: 8px; flex-shrink: 0; border-radius: 999px; background: #38A1DB; box-shadow: 0 0 6px rgba(56,161,219,0.55); }
    .badge { font-size: 10.5px; font-weight: 600; color: #192F60; background: #EBF3F5; border: 1px solid #38A1DB; padding: 3px 8px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; }
    .wrap { max-width: 560px; margin: 0 auto; padding: 14px; box-sizing: border-box; }
    .card { background: #EBF3F5; border: 1px solid #C2D5DC; border-radius: 10px; padding: 14px; margin-bottom: 12px; }
    label { display: block; font-size: 11px; font-weight: 600; color: #1E293B; margin-bottom: 5px; }
    select, input, button { font-family: inherit; }
    select, input { width: 100%; padding: 8px 10px; background: #FFFFFF; color: #0B0B0D; border: 1px solid #53727D; border-radius: 7px; font-size: 13px; box-sizing: border-box; margin-bottom: 12px; }
    select { appearance: none; -webkit-appearance: none; padding: 8px 34px 8px 10px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23192F60' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; background-size: 14px; }
    select:focus, input:focus, button:focus-visible { outline: 2px solid #192F60; outline-offset: 1px; }
    .preview { border: 1px solid #53727D; padding: 12px; border-radius: 8px; background: #ffffff; color: #111827; overflow-x: auto; -webkit-overflow-scrolling: touch; max-width: 100%; box-sizing: border-box; font-size: 13px; }
    .preview table { max-width: 100%; }
    .preview td, .preview p, .preview div { overflow-wrap: anywhere; word-break: break-word; }
    .btn { background: #192F60; color: #F8FBF8; border: 1px solid #192F60; border-radius: 7px; padding: 10px 12px; font-weight: 700; cursor: pointer; width: 100%; font-size: 13px; transition: background 0.15s; }
    .btn:hover { background: #234182; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .status { font-size: 12px; color: #155E8A; margin-top: 8px; min-height: 16px; }
  </style>
</head>
<body>
  <header>
    <span class="brand"><span class="brand-dot" aria-hidden="true"></span>ZEDTWO SIGNATURES ADD-IN</span>
    <span id="hostBadge" class="badge">Standalone Preview</span>
  </header>
  <main class="wrap">
    <div class="card">
      <label for="userSelect">Sender Profile</label>
      <select id="userSelect"></select>
      <label for="ruleSelect">Signature Rule</label>
      <select id="ruleSelect"></select>
      <div id="previewBox" class="preview">Loading signatures...</div>
      <div style="margin-top:12px;">
        <button id="applyBtn" class="btn">Insert Signature into Compose</button>
      </div>
      <div id="status" class="status"></div>
    </div>
  </main>
  <script>
    const BASE = ${JSON.stringify(cleanBase)};
    let officeReady = false;
    let hostUserEmail = '';

    function syncUserDropdownToHost() {
      if (!hostUserEmail) return;
      const sel = document.getElementById('userSelect');
      for (const opt of sel.options) {
        if (opt.value.toLowerCase() === hostUserEmail.toLowerCase()) {
          sel.value = opt.value;
          break;
        }
      }
    }

    if (window.Office && Office.onReady) {
      Office.onReady((info) => {
        if (info && info.host) {
          officeReady = true;
          document.getElementById('hostBadge').textContent = 'Auto-Insert Ready: ' + info.host;
          if (Office.context && Office.context.mailbox && Office.context.mailbox.userProfile) {
            hostUserEmail = Office.context.mailbox.userProfile.emailAddress || '';
            syncUserDropdownToHost();
            refreshPreview();
          }
        }
      });
    }

    let currentHtml = '';
    async function loadInit() {
      try {
        const session = await fetch(BASE + '/api/auth/session').then(r => r.ok ? r.json() : null).catch(() => null);
        if (session && session.authenticated === false) {
          document.getElementById('previewBox').innerHTML =
            '<span style="color:#53727D;font-size:12px;">Sign in to ZedTwo with Microsoft 365 to preview and insert tenant signatures.</span>';
          document.getElementById('applyBtn').disabled = true;
          return;
        }
        const [usersRes, rulesRes] = await Promise.all([
          fetch(BASE + '/api/directory/users').then(r => r.ok ? r.json() : null),
          fetch(BASE + '/api/rules').then(r => r.ok ? r.json() : null)
        ]);
        if (!usersRes || !Array.isArray(usersRes.users) || !rulesRes || !Array.isArray(rulesRes.rules)) {
          document.getElementById('previewBox').innerHTML =
            '<span style="color:#53727D;font-size:12px;">Sign in to ZedTwo with Microsoft 365 to preview and insert tenant signatures.</span>';
          document.getElementById('applyBtn').disabled = true;
          return;
        }
        const userSel = document.getElementById('userSelect');
        usersRes.users.forEach(u => {
          const o = document.createElement('option');
          o.value = u.email;
          o.textContent = u.displayName + ' (' + u.email + ')';
          userSel.appendChild(o);
        });
        syncUserDropdownToHost();
        const ruleSel = document.getElementById('ruleSelect');
        rulesRes.rules.filter(r => r.kind === 'outlook' || r.kind === 'cloud').forEach(r => {
          const o = document.createElement('option');
          o.value = r.id;
          o.textContent = r.name + ' [' + (r.kind === 'outlook' ? 'client' : r.kind) + ']';
          ruleSel.appendChild(o);
        });
        userSel.onchange = refreshPreview;
        ruleSel.onchange = refreshPreview;
        await refreshPreview();
      } catch {
        document.getElementById('previewBox').innerHTML =
          '<span style="color:#475569;font-size:12px;">Unable to load signatures right now.</span>';
      }
    }

    async function refreshPreview() {
      const fromEmail = document.getElementById('userSelect').value;
      const ruleId = document.getElementById('ruleSelect').value;
      if (!fromEmail || !ruleId) return;
      const res = await fetch(BASE + '/api/rules/' + encodeURIComponent(ruleId) + '/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: fromEmail })
      }).then(r => r.json());
      currentHtml = res.html || '';
      document.getElementById('previewBox').innerHTML = currentHtml;
    }

    document.getElementById('applyBtn').onclick = async () => {
      const st = document.getElementById('status');
      if (officeReady && Office.context && Office.context.mailbox && Office.context.mailbox.item) {
        Office.context.mailbox.item.body.setSignatureAsync(
          '<div class="zedtwo-signature" style="margin-top:14px;">' + currentHtml + '</div>',
          { coercionType: Office.CoercionType.Html },
          (res) => {
            st.textContent = res.status === Office.AsyncResultStatus.Succeeded
              ? 'Signature inserted into email!'
              : 'Error: ' + res.error.message;
          }
        );
      } else {
        try {
          const blobHtml = new Blob([currentHtml], { type: 'text/html' });
          const blobTxt = new Blob([document.getElementById('previewBox').innerText], { type: 'text/plain' });
          await navigator.clipboard.write([new ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobTxt })]);
          st.textContent = 'Copied rich HTML signature to clipboard!';
        } catch {
          st.textContent = 'Preview ready — copy directly from the preview box.';
        }
      }
    };
    loadInit();
  </script>
</body>
</html>`;
}

export interface ComposeSignatureRequest {
  fromEmail: string;
  toEmails?: string[];
  subject?: string;
  isReply?: boolean;
  ruleIdOverride?: string;
  clientPlatform?: string;
  clientVersion?: string;
  manifestVersion?: string;
  baseUrl?: string;
}

export interface ComposeSignatureResult {
  insert: boolean;
  disableNative: boolean;
  ruleId: string | null;
  ruleName: string | null;
  ruleEditedAt?: string | null;
  html: string;
  plainText: string;
  matchedBy: 'override' | 'preferred' | 'rule_engine' | 'default_fallback' | 'none';
  reason?: string;
}

function wrapClientSignatureRevision(html: string): string {
  if (!html) return '';
  if (html.includes('<!--zedtwo-sig-start-->')) return html;
  return `<!--zedtwo-sig-start-->${html}<!--zedtwo-sig-end-->`;
}

async function renderStandaloneRuleBlock(
  rule: SignatureRule,
  senderUser: DirectoryUser | null,
  conditionals: ConditionalPlaceholder[],
  params: { subject: string; recipientEmail: string; isReply: boolean; baseUrl?: string }
): Promise<{ html: string; plainText: string }> {
  let templateHtml = rule.design.primaryHtml;
  if (rule.design.conversationMode === 'first_only' && params.isReply) {
    return { html: '', plainText: '' };
  }
  if (
    rule.design.conversationMode === 'different_first_subsequent' &&
    params.isReply &&
    rule.design.subsequentHtml
  ) {
    templateHtml = rule.design.subsequentHtml;
  }

  const ctx = {
    subject: params.subject,
    recipientEmail: params.recipientEmail,
    baseUrl: params.baseUrl,
    ruleId: rule.id,
  };
  const sigHtml = await resolvePlaceholders(templateHtml, senderUser, conditionals, ctx, 'html');
  const headerHtml = rule.design.headerHtml
    ? await resolvePlaceholders(rule.design.headerHtml, senderUser, conditionals, ctx, 'html')
    : '';
  const leftBannerHtml = rule.design.leftBannerHtml
    ? await resolvePlaceholders(rule.design.leftBannerHtml, senderUser, conditionals, ctx, 'html')
    : '';
  const rightBannerHtml = rule.design.rightBannerHtml
    ? await resolvePlaceholders(rule.design.rightBannerHtml, senderUser, conditionals, ctx, 'html')
    : '';

  let content = sigHtml ? `<div class="zedtwo-signature" style="margin-top:14px;">${sigHtml}</div>` : '';
  if (headerHtml) {
    content = `<div class="zedtwo-header-banner" style="margin-bottom:12px;">${headerHtml}</div>${content}`;
  }
  if (leftBannerHtml || rightBannerHtml) {
    content = `<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;"><tr>${
      leftBannerHtml
        ? `<td style="vertical-align:top;padding-right:14px;width:160px;">${leftBannerHtml}</td>`
        : ''
    }<td style="vertical-align:top;">${content}</td>${
      rightBannerHtml
        ? `<td style="vertical-align:top;padding-left:14px;width:160px;">${rightBannerHtml}</td>`
        : ''
    }</tr></table>`;
  }

  const plainSource =
    rule.design.conversationMode === 'different_first_subsequent' &&
    params.isReply &&
    rule.design.subsequentPlainText
      ? rule.design.subsequentPlainText
      : rule.design.primaryPlainText;
  const plainText = plainSource
    ? await resolvePlaceholders(plainSource, senderUser, conditionals, ctx, 'plain')
    : htmlToPlainText(content);

  return { html: content, plainText };
}

export async function resolveClientComposeSignature(
  req: ComposeSignatureRequest,
  deps: {
    tenant: Tenant;
    rules: SignatureRule[];
    users: DirectoryUser[];
    conditionals: ConditionalPlaceholder[];
  }
): Promise<ComposeSignatureResult> {
  const disableNative = Boolean(deps.tenant.outlookAddin?.disableNativeSignatures);
  if (deps.tenant.isBlocked) {
    return {
      insert: false,
      disableNative: false,
      ruleId: null,
      ruleName: null,
      html: '',
      plainText: '',
      matchedBy: 'none',
      reason: deps.tenant.blockedReason || 'Organization access has been suspended by platform administrator.',
    };
  }
  const platform = (req.clientPlatform || '').trim().toLowerCase();
  if ((platform === 'ios' || platform === 'android') && deps.tenant.outlookAddin?.mobileEnabled === false) {
    return {
      insert: false,
      disableNative,
      ruleId: null,
      ruleName: null,
      html: '',
      plainText: '',
      matchedBy: 'none',
      reason: 'Mobile add-in insertion is disabled in tenant settings.',
    };
  }
  if (deps.tenant.signatureMode === 'cloud' && !req.ruleIdOverride) {
    return {
      insert: false,
      disableNative,
      ruleId: null,
      ruleName: null,
      html: '',
      plainText: '',
      matchedBy: 'none',
      reason: 'Tenant signatureMode is set to cloud-only.',
    };
  }

  const scopedUsers = deps.users.filter((u) => userBelongsToTenant(u, deps.tenant, deps.tenant.id));
  const scopedRules = filterRulesForTenant(deps.rules, deps.tenant, deps.tenant.id);

  const fromEmail = (req.fromEmail || '').trim();
  const toEmails = (req.toEmails ?? []).map((e) => e.trim()).filter(Boolean);
  const isReply = Boolean(req.isReply);
  const subject = req.subject || '';
  const senderUser =
    scopedUsers.find((u) => u.email.trim().toLowerCase() === fromEmail.toLowerCase()) ??
    (fromEmail
      ? {
          id: 'compose-fallback',
          tenantId: deps.tenant.id,
          firstName: fromEmail.split('@')[0] || 'User',
          lastName: '',
          displayName: fromEmail.split('@')[0] || fromEmail,
          initials: (fromEmail[0] || 'U').toUpperCase(),
          email: fromEmail,
          title: '',
          department: '',
          company: deps.tenant.name,
          office: '',
          phone: '',
          mobile: '',
          homePhone: '',
          fax: '',
          pager: '',
          street: '',
          city: '',
          state: '',
          postalCode: '',
          country: '',
          postOfficeBox: '',
          webPage: deps.tenant.primaryDomain ? `https://${deps.tenant.primaryDomain}` : '',
          notes: '',
          photoUrl: '',
          groups: [],
          customAttributes: {},
          codeTwoAttributes: {},
        }
      : null);

  const publishedClientRules = [...scopedRules]
    .filter((r) => r.published && r.kind === 'outlook')
    .sort((a, b) => a.priority - b.priority);

  if (req.ruleIdOverride) {
    const rule = scopedRules.find((r) => r.id === req.ruleIdOverride);
    if (rule) {
      const rendered = await renderStandaloneRuleBlock(rule, senderUser, deps.conditionals, {
        subject,
        recipientEmail: toEmails[0] ?? '',
        isReply,
        baseUrl: req.baseUrl,
      });
      return {
        insert: Boolean(rendered.html),
        disableNative,
        ruleId: rule.id,
        ruleName: rule.name,
        ruleEditedAt: rule.lastEditedAt ?? null,
        html: wrapClientSignatureRevision(rendered.html),
        plainText: rendered.plainText,
        matchedBy: 'override',
      };
    }
  }

  if (
    deps.tenant.outlookAddin?.allowPreferredSignature &&
    senderUser?.preferredOutlookSignatureId
  ) {
    const pref = publishedClientRules.find((r) => r.id === senderUser.preferredOutlookSignatureId);
    if (pref) {
      const rendered = await renderStandaloneRuleBlock(pref, senderUser, deps.conditionals, {
        subject,
        recipientEmail: toEmails[0] ?? '',
        isReply,
        baseUrl: req.baseUrl,
      });
      if (rendered.html) {
        return {
          insert: true,
          disableNative,
          ruleId: pref.id,
          ruleName: pref.name,
          ruleEditedAt: pref.lastEditedAt ?? null,
          html: wrapClientSignatureRevision(rendered.html),
          plainText: rendered.plainText,
          matchedBy: 'preferred',
        };
      }
    }
  }

  const evalUsers = senderUser && senderUser.id === 'compose-fallback' ? [...scopedUsers, senderUser] : scopedUsers;
  const evaluation = await evaluateRules(
    {
      fromEmail,
      toEmails,
      subject,
      bodyHtml: '',
      isReply,
      modeFilter: 'outlook',
      baseUrl: req.baseUrl,
    },
    {
      tenant: deps.tenant,
      rules: scopedRules,
      users: evalUsers,
      conditionals: deps.conditionals,
    }
  );

  if (evaluation.appliedRuleIds.length > 0 && evaluation.finalHtml) {
    const appliedRule = scopedRules.find((r) => r.id === evaluation.appliedRuleIds[0]);
    return {
      insert: true,
      disableNative,
      ruleId: evaluation.appliedRuleIds[0],
      ruleName: evaluation.appliedRuleNames[0] || null,
      ruleEditedAt: appliedRule?.lastEditedAt ?? null,
      html: wrapClientSignatureRevision(evaluation.finalHtml),
      plainText: evaluation.finalPlain,
      matchedBy: 'rule_engine',
    };
  }

  // When opening a fresh email before typing recipients, check defaultForNew / defaultForReplies
  if (toEmails.length === 0) {
    const defaultRule = publishedClientRules.find((r) =>
      isReply ? r.logic?.defaultForReplies : r.logic?.defaultForNew
    );
    if (defaultRule) {
      const rendered = await renderStandaloneRuleBlock(
        defaultRule,
        senderUser,
        deps.conditionals,
        {
          subject,
          recipientEmail: '',
          isReply,
          baseUrl: req.baseUrl,
        }
      );
      if (rendered.html) {
        return {
          insert: true,
          disableNative,
          ruleId: defaultRule.id,
          ruleName: defaultRule.name,
          ruleEditedAt: defaultRule.lastEditedAt ?? null,
          html: wrapClientSignatureRevision(rendered.html),
          plainText: rendered.plainText,
          matchedBy: 'default_fallback',
        };
      }
    }
  }

  return {
    insert: false,
    disableNative,
    ruleId: null,
    ruleName: null,
    ruleEditedAt: null,
    html: '',
    plainText: '',
    matchedBy: 'none',
    reason: 'No published client-side signature rule matched.',
  };
}

export async function recordAddinComposeHeartbeat(params: {
  fromEmail: string;
  clientPlatform?: string;
  clientVersion?: string;
  manifestVersion?: string;
  tenants: Tenant[];
  saveTenant: (t: Tenant) => Promise<unknown> | unknown;
}): Promise<void> {
  const email = params.fromEmail.trim().toLowerCase();
  if (!email) return;
  const domain = email.split('@')[1] || '';
  const target =
    (domain ? params.tenants.find((t) => t.primaryDomain.toLowerCase() === domain) : null) ??
    params.tenants[0];
  if (!target) return;

  const prev = target.m365Provisioning;
  const lastMs = prev?.lastAddinHeartbeatAt ? new Date(prev.lastAddinHeartbeatAt).getTime() : 0;
  const nextPlatform = params.clientPlatform?.trim() || prev?.lastAddinPlatform || null;
  const nextClientVersion = params.clientVersion?.trim() || prev?.lastAddinClientVersion || null;
  const nextDeployedVersion = params.manifestVersion?.trim() || prev?.deployedVersion || OUTLOOK_ADDIN_MANIFEST_VERSION;
  const changedPlatformOrVersion =
    (Boolean(params.clientPlatform?.trim()) && params.clientPlatform?.trim() !== prev?.lastAddinPlatform) ||
    (Boolean(params.manifestVersion?.trim()) && params.manifestVersion?.trim() !== prev?.deployedVersion);

  // Debounce frequent keystroke updates during OnMessageRecipientsChanged (60s window) unless platform/version changed
  if (
    !changedPlatformOrVersion &&
    prev?.addinVerifiedLive &&
    Date.now() - lastMs < 60_000 &&
    prev.lastAddinSenderEmail === email
  ) {
    return;
  }

  await params.saveTenant({
    ...target,
    m365Provisioning: {
      msTenantId: target.msTenantId || prev?.msTenantId,
      oauthConnected: Boolean(prev?.oauthConnected),
      directorySynced: Boolean(prev?.directorySynced),
      defaultRulesProvisioned: Boolean(prev?.defaultRulesProvisioned),
      addinVerifiedLive: true,
      lastAddinHeartbeatAt: new Date().toISOString(),
      lastAddinSenderEmail: email,
      lastAddinPlatform: nextPlatform,
      lastAddinClientVersion: nextClientVersion,
      lastProvisionedAt: prev?.lastProvisionedAt ?? null,
      deployedVersion: nextDeployedVersion,
    },
  });
}
