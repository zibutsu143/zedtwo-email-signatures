import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.ts';
import { AdminPanelApp } from './components/Admin/AdminPanelApp.tsx';
import { AttributesManagerApp } from './components/Attributes/AttributesManagerApp.tsx';
import { MyUserInfoApp } from './components/Attributes/MyUserInfoApp.tsx';
import { DeliveryHubApp } from './components/Delivery/DeliveryHubApp.tsx';
import { OutlookAddinApp } from './components/Delivery/OutlookAddinApp.tsx';
import { SignatureEditorModal } from './components/Editor/SignatureEditorModal.tsx';
import { InsightsApp } from './components/Insights/InsightsApp.tsx';
import { AppShell, getDefaultNavItems } from './components/Shell/AppShell.tsx';
import { RulesManagerApp } from './components/Signatures/RulesManagerApp.tsx';
import type {
  AdminMember,
  AppId,
  AttributeConfig,
  ConditionalPlaceholder,
  DirectoryUser,
  MailMessage,
  SignatureRule,
  SignatureTemplate,
  Survey,
  Tenant,
  TrackedLink,
} from './types/models.ts';

function resolveInitialApp(): AppId {
  if (typeof window === 'undefined') return 'signatures';
  const param = new URLSearchParams(window.location.search).get('app');
  const valid: AppId[] = ['signatures', 'admin', 'addin', 'attributes', 'user-info', 'insights', 'delivery'];
  if (param && valid.includes(param as AppId)) return param as AppId;
  const host = window.location.hostname.toLowerCase();
  if (host === 'admin.localhost' || host.startsWith('admin.') || host.startsWith('zedtwo-admin.')) {
    return 'admin';
  }
  if (
    host === 'signatures.localhost' ||
    host.startsWith('signatures.') ||
    host.startsWith('zedtwo-signatures.')
  ) {
    return 'signatures';
  }
  return 'signatures';
}

export function App() {
  const [activeApp, setActiveApp] = useState<AppId>(resolveInitialApp);
  const [activeNav, setActiveNav] = useState<string>(() => getDefaultNavItems(resolveInitialApp())[0]?.id || 'signatures');
  const [loading, setLoading] = useState(true);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [attributes, setAttributes] = useState<AttributeConfig[]>([]);
  const [rules, setRules] = useState<SignatureRule[]>([]);
  const [templates, setTemplates] = useState<SignatureTemplate[]>([]);
  const [conditionals, setConditionals] = useState<ConditionalPlaceholder[]>([]);
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [trackedLinks, setTrackedLinks] = useState<TrackedLink[]>([]);
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [activeUserEmail, setActiveUserEmail] = useState('');

  // Full-screen Ribbon Editor session
  const [editorSession, setEditorSession] = useState<{
    rule: SignatureRule;
    target: 'primary' | 'subsequent';
  } | null>(null);

  const loadAll = useCallback(async () => {
    const [
      tRes,
      aRes,
      uRes,
      attrRes,
      rRes,
      tplRes,
      cpRes,
      svRes,
      lnkRes,
      msgRes,
    ] = await Promise.all([
      api.listTenants(),
      api.listAdmins(),
      api.listUsers(),
      api.listAttributes(),
      api.listRules(),
      api.listTemplates(),
      api.listConditionals(),
      api.listSurveys(),
      api.listTrackedLinks(),
      api.listMessages(),
    ]);

    setTenants(tRes.tenants);
    setAdmins(aRes.admins);
    setUsers(uRes.users);
    setGroups(uRes.groups);
    setAttributes(attrRes.attributes);
    setRules(rRes.rules);
    setTemplates(tplRes.templates);
    setConditionals(cpRes.conditionals);
    setSurveys(svRes.surveys);
    setTrackedLinks(lnkRes.links);
    setMessages(msgRes.messages);
    setActiveUserEmail((prev) => prev || uRes.users[0]?.email || '');
  }, []);

  useEffect(() => {
    loadAll()
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [loadAll]);

  const handleSelectApp = (app: AppId, nav?: string) => {
    const shouldSplitWindow =
      (activeApp === 'admin' && app !== 'admin') ||
      (app === 'admin' && activeApp !== 'admin');
    if (shouldSplitWindow && typeof window !== 'undefined') {
      const params = new URLSearchParams({ targetApp: app });
      if (nav) params.set('nav', nav);
      window.open(`/api/auth/sso/open?${params.toString()}`, '_blank');
      return;
    }
    setActiveApp(app);
    const items = getDefaultNavItems(app);
    setActiveNav(nav || items[0]?.id || '');
  };

  useEffect(() => {
    const navParam = new URLSearchParams(window.location.search).get('nav');
    if (navParam) setActiveNav(navParam);
    const onBillingNav = () => {
      setActiveApp('admin');
      setActiveNav('billing');
    };
    window.addEventListener('zedtwo:navigate-admin-billing', onBillingNav);
    return () => window.removeEventListener('zedtwo:navigate-admin-billing', onBillingNav);
  }, []);

  const primaryTenant = tenants[0] ?? null;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FBF8] text-[#0B0B0D] text-sm">
        <div className="flex items-center gap-3 rounded-xl border border-[#53727D]/60 bg-[#EBF3F5] px-5 py-3.5 shadow-md">
          <span className="h-2.5 w-2.5 rounded-full bg-[#38A1DB] animate-pulse" />
          <span className="font-medium tracking-tight">Loading ZedTwo Email Signatures Studio...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeApp={activeApp}
        activeNav={activeNav}
        onSelectApp={handleSelectApp}
        onSelectNav={setActiveNav}
        tenant={primaryTenant}
        users={users}
        activeUserEmail={activeUserEmail}
        onChangeActiveUser={setActiveUserEmail}
      >
        {activeApp === 'signatures' && (
          <RulesManagerApp
            activeNav={activeNav}
            tenant={primaryTenant}
            rules={rules}
            templates={templates}
            users={users}
            groups={groups}
            admins={admins}
            onRefresh={loadAll}
            onOpenEditor={(rule, target) => setEditorSession({ rule, target })}
            onQuickUseTemplate={async (tpl) => {
              const created = await api.createRule({
                kind: tpl.category === 'Auto reply' ? 'autoresponder' : 'cloud',
                name: `${tpl.name} Signature`,
                design: {
                  conversationMode: 'same_every',
                  convertPlainTextToHtml: true,
                  signaturePosition: 'under_latest_reply',
                  primaryHtml: tpl.html,
                  primaryPlainText: tpl.plainText,
                  subsequentHtml: '',
                  subsequentPlainText: '',
                  headerHtml: '',
                  leftBannerHtml: '',
                  rightBannerHtml: '',
                  sectionBehaviors: {
                    signature: {
                      enabled: true,
                      repeatMode: 'every_email',
                      position: 'under_latest_reply',
                    },
                    header: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
                    leftBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
                    rightBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
                  },
                },
              });
              await loadAll();
              setEditorSession({ rule: created.rule, target: 'primary' });
            }}
          />
        )}

        {activeApp === 'admin' && (
          <AdminPanelApp
            activeNav={activeNav}
            tenants={tenants}
            admins={admins}
            onRefresh={loadAll}
            onNavigateApp={handleSelectApp}
          />
        )}

        {activeApp === 'attributes' && (
          <AttributesManagerApp
            activeNav={activeNav}
            users={users}
            attributes={attributes}
            onRefresh={loadAll}
          />
        )}

        {activeApp === 'user-info' && (
          <MyUserInfoApp
            activeNav={activeNav}
            users={users}
            activeUserEmail={activeUserEmail}
            attributes={attributes}
            rules={rules}
            onRefresh={loadAll}
          />
        )}

        {activeApp === 'insights' && (
          <InsightsApp
            activeNav={activeNav}
            surveys={surveys}
            trackedLinks={trackedLinks}
            onRefresh={loadAll}
          />
        )}

        {activeApp === 'addin' && (
          <OutlookAddinApp
            tenant={primaryTenant}
            onGoToAdminSettings={() => handleSelectApp('admin', 'tenants')}
          />
        )}

        {activeApp === 'delivery' && (
          <DeliveryHubApp
            activeNav={activeNav}
            tenant={primaryTenant}
            users={users}
            rules={rules}
            messages={messages}
            activeUserEmail={activeUserEmail}
            onRefreshMessages={loadAll}
            onGoToAdminSmtp={() => handleSelectApp('admin', 'tenants')}
          />
        )}
      </AppShell>

      {editorSession && (
        <SignatureEditorModal
          key={`${editorSession.rule.id}-${editorSession.target}-${editorSession.rule.lastEditedAt}`}
          rule={editorSession.rule}
          target={editorSession.target}
          templates={templates}
          users={users}
          attributes={attributes}
          conditionals={conditionals}
          surveys={surveys}
          onRefreshTemplates={loadAll}
          onRefreshConditionals={loadAll}
          onApply={async (updated) => {
            await api.updateRule(updated.id, updated);
            await loadAll();
            setEditorSession(null);
          }}
          onClose={() => setEditorSession(null)}
        />
      )}
    </>
  );
}

export default App;
