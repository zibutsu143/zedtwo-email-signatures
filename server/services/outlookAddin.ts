import type { Tenant } from '../../src/types/models.ts';

export function generateOutlookManifestXml(baseUrl: string, tenant: Tenant): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp
  xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0"
  xsi:type="MailApp">
  <Id>8e2f6e1a-5d22-4f9c-b2c1-991a8f347701</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>${tenant.name} — Signatures Studio</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="ZedTwo Signatures Add-in" />
  <Description DefaultValue="Insert company-managed ZedTwo email signatures directly while composing." />
  <IconUrl DefaultValue="${cleanBase}/favicon.ico" />
  <HighResolutionIconUrl DefaultValue="${cleanBase}/favicon.ico" />
  <SupportUrl DefaultValue="${cleanBase}" />
  <AppDomains>
    <AppDomain>${cleanBase}</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Mailbox" />
  </Hosts>
  <Requirements>
    <Sets>
      <Set Name="Mailbox" MinVersion="1.10" />
    </Sets>
  </Requirements>
  <FormSettings>
    <Form xsi:type="ItemEdit">
      <DesktopSettings>
        <SourceLocation DefaultValue="${cleanBase}/outlook-addin/taskpane" />
      </DesktopSettings>
    </Form>
  </FormSettings>
  <Permissions>ReadWriteItem</Permissions>
  <Rule xsi:type="RuleCollection" Mode="Or">
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Edit" />
  </Rule>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides/1.1" xsi:type="VersionOverridesV1_1">
      <Requirements>
        <bt:Sets DefaultMinVersion="1.10">
          <bt:Set Name="Mailbox" />
        </bt:Sets>
      </Requirements>
      <Hosts>
        <Host xsi:type="MailHost">
          <DesktopFormFactor>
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
          </DesktopFormFactor>
        </Host>
      </Hosts>
      <Resources>
        <bt:Images>
          <bt:Image id="Icon.16x16" DefaultValue="${cleanBase}/favicon.ico" />
          <bt:Image id="Icon.32x32" DefaultValue="${cleanBase}/favicon.ico" />
          <bt:Image id="Icon.80x80" DefaultValue="${cleanBase}/favicon.ico" />
        </bt:Images>
        <bt:Urls>
          <bt:Url id="Taskpane.Url" DefaultValue="${cleanBase}/outlook-addin/taskpane" />
        </bt:Urls>
        <bt:ShortStrings>
          <bt:String id="GroupLabel" DefaultValue="ZedTwo Signatures" />
          <bt:String id="TaskpaneButton.Label" DefaultValue="Email Signatures" />
        </bt:ShortStrings>
        <bt:LongStrings>
          <bt:String id="TaskpaneButton.Tooltip" DefaultValue="Choose or insert your personalized ZedTwo signature." />
        </bt:LongStrings>
      </Resources>
    </VersionOverrides>
  </VersionOverrides>
</OfficeApp>`;
}

export function renderOutlookTaskpaneHtml(baseUrl: string, isPreview = false): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const officeScriptLoader = isPreview
    ? ''
    : `<script>
    if (/_host_Info|et=|outlook/i.test(window.location.search)) {
      var s = document.createElement('script');
      s.src = 'https://appsforoffice.microsoft.com/lib/1/hosted/office.js';
      document.head.appendChild(s);
    }
  </script>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ZedTwo — Mail Client Add-in</title>
  ${officeScriptLoader}
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; margin: 0; background: #f3f4f6; color: #111827; }
    header { background: #0b0e14; color: #fff; padding: 12px 14px; border-bottom: 3px solid #2563eb; display: flex; justify-content: space-between; align-items: center; }
    .wrap { padding: 14px; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 12px; }
    label { display: block; font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 4px; }
    select, input { width: 100%; padding: 7px 9px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; box-sizing: border-box; margin-bottom: 10px; }
    .preview { border: 1px dashed #9ca3af; padding: 10px; border-radius: 6px; background: #fff; overflow-x: auto; }
    .btn { background: #2563eb; color: #fff; border: 0; border-radius: 6px; padding: 9px 12px; font-weight: 600; cursor: pointer; width: 100%; font-size: 13px; }
    .btn:hover { background: #1d4ed8; }
    .status { font-size: 12px; color: #2563eb; margin-top: 8px; min-height: 16px; }
  </style>
</head>
<body>
  <header>
    <strong style="font-size:13px;">ZEDTWO SIGNATURES ADD-IN</strong>
    <span id="hostBadge" style="font-size:11px;opacity:.85;">Standalone Preview</span>
  </header>
  <div class="wrap">
    <div class="card">
      <label for="userSelect">Sender Profile</label>
      <select id="userSelect"></select>
      <label for="ruleSelect">Signature Rule</label>
      <select id="ruleSelect"></select>
      <div id="previewBox" class="preview">Loading signatures...</div>
      <div style="margin-top:10px;">
        <button id="applyBtn" class="btn">Insert Signature into Compose</button>
      </div>
      <div id="status" class="status"></div>
    </div>
  </div>
  <script>
    const BASE = ${JSON.stringify(cleanBase)};
    let officeReady = false;
    if (window.Office && Office.onReady) {
      Office.onReady((info) => {
        if (info && info.host) {
          officeReady = true;
          document.getElementById('hostBadge').textContent = 'Connected: ' + info.host;
          if (Office.context && Office.context.mailbox && Office.context.mailbox.userProfile) {
            const email = Office.context.mailbox.userProfile.emailAddress;
            const sel = document.getElementById('userSelect');
            for (const opt of sel.options) {
              if (opt.value.toLowerCase() === email.toLowerCase()) { sel.value = opt.value; break; }
            }
          }
        }
      });
    }

    let currentHtml = '';
    async function loadInit() {
      const [usersRes, rulesRes] = await Promise.all([
        fetch(BASE + '/api/directory/users').then(r => r.json()),
        fetch(BASE + '/api/rules').then(r => r.json())
      ]);
      const userSel = document.getElementById('userSelect');
      usersRes.users.forEach(u => {
        const o = document.createElement('option');
        o.value = u.email;
        o.textContent = u.displayName + ' (' + u.email + ')';
        userSel.appendChild(o);
      });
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
          currentHtml,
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
