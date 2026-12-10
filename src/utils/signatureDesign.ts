import type { SignatureRule } from '../types/models.ts';

/**
 * Composes a visual signature block (header, optional left/right banners, and
 * primary or subsequent signature HTML) matching the server rule engine layout.
 */
export function composeDesignPreviewHtml(
  design: SignatureRule['design'],
  variant: 'primary' | 'subsequent' = 'primary'
): string {
  const sigHtml =
    variant === 'subsequent' && design.conversationMode === 'different_first_subsequent'
      ? design.subsequentHtml || design.primaryHtml
      : design.primaryHtml;

  let content = sigHtml || '';
  if (design.headerHtml) {
    content = `<div class="zedtwo-header-banner" style="margin-bottom:12px;">${design.headerHtml}</div>${content}`;
  }

  if (design.leftBannerHtml || design.rightBannerHtml) {
    const leftCell = design.leftBannerHtml
      ? `<td style="vertical-align:top;padding-right:14px;width:160px;">${design.leftBannerHtml}</td>`
      : '';
    const rightCell = design.rightBannerHtml
      ? `<td style="vertical-align:top;padding-left:14px;width:160px;">${design.rightBannerHtml}</td>`
      : '';
    content = `<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;"><tr>${leftCell}<td style="vertical-align:top;">${content}</td>${rightCell}</tr></table>`;
  }

  return content;
}
