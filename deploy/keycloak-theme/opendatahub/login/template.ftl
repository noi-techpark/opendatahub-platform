<#import "field.ftl" as field>
<#import "icons.ftl" as icons>
<#macro username>
  <#assign label>
    <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
  </#assign>
  <div class="${properties.kcFormGroupClass}">
    <div class="${properties.kcFormGroupLabelClass}">
      <label for="kc-attempted-username" class="${properties.kcFormLabelClass}">${label}</label>
      <a class="odh-link odh-field__action" id="reset-login" href="${url.loginRestartFlowUrl}">${msg("restartLoginTooltip")}</a>
    </div>
    <span class="${properties.kcInputClass} ${properties.kcFormReadOnlyClass}">
      <input id="kc-attempted-username" value="${auth.attemptedUsername}" readonly>
    </span>
  </div>
</#macro>

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html class="${properties.kcHtmlClass!}" lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>

<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="robots" content="noindex, nofollow">
    <meta name="color-scheme" content="light">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <link rel="icon" type="image/svg+xml" href="${url.resourcesPath}/design/odh-logo.svg" />
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <script type="importmap">
        {
            "imports": {
                "rfc4648": "${url.resourcesCommonPath}/vendor/rfc4648/rfc4648.js"
            }
        }
    </script>
    <#if properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="module" src="${url.resourcesPath}/js/password-visibility.js"></script>
    <script type="module">
        import { startSessionPolling } from "${url.resourcesPath}/js/authChecker.js";

        startSessionPolling(
            "${url.ssoLoginInOtherTabsUrl?no_esc}"
        );
    </script>
    <script type="module">
        document.addEventListener("click", (event) => {
            const link = event.target.closest("a[data-once-link]");

            if (!link) {
                return;
            }

            if (link.getAttribute("aria-disabled") === "true") {
                event.preventDefault();
                return;
            }

            const { disabledClass } = link.dataset;

            if (disabledClass) {
                link.classList.add(...disabledClass.trim().split(/\s+/));
            }

            link.setAttribute("role", "link");
            link.setAttribute("aria-disabled", "true");
        });
    </script>
    <#if authenticationSession??>
        <script type="module">
            import { checkAuthSession } from "${url.resourcesPath}/js/authChecker.js";

            checkAuthSession(
                "${authenticationSession.authSessionIdHash}"
            );
        </script>
    </#if>
</head>

<#-- Leaving the sign-in is always possible: pages reached without a client (an expired link), or with a base URL that is not http(s), fall back to the site. -->
<#assign homeUrl = ((client.baseUrl)!'')?trim>
<#if !homeUrl?matches("https?://.+", "i")><#assign homeUrl = "https://opendatahub.com"></#if>
<body class="${properties.kcBodyClass!}" data-page-id="login-${pageId}">
<main class="odh-main">
  <div class="odh-back">
    <a class="odh-back__link" id="odh-back-home" href="${homeUrl}"><@icons.svg "arrow-left"/>${msg("odhBackToHome")}</a>
  </div>
  <div class="odh-card">
    <a class="odh-logo-link" href="${homeUrl}"><img class="odh-logo" src="${url.resourcesPath}/design/odh-logo.svg" alt="Open Data Hub" width="35" height="35"></a>
    <h1 id="kc-page-title" class="odh-title"><#nested "header"></h1>

    <div class="odh-stack">
      <#if auth?has_content && auth.showUsername() && !auth.showResetCredentials()>
        <div class="${properties.kcFormClass}">
          <#nested "show-username">
          <@username />
        </div>
      </#if>

      <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
        <div id="kc-message" class="${properties.kcAlertClass} odh-alert--${message.type}" role="${(message.type = 'error')?then('alert', 'status')}">
          <span class="${properties.kcAlertIconClass}">
            <#switch message.type>
              <#case "success"><@icons.svg "check"/><#break>
              <#case "warning"><@icons.svg "warning"/><#break>
              <#case "error"><@icons.svg "alert"/><#break>
              <#default><@icons.svg "info"/>
            </#switch>
          </span>
          <span class="${properties.kcAlertTitleClass}">${kcSanitize(message.summary)?no_esc}</span>
        </div>
      </#if>

      <#nested "form">

      <#nested "socialProviders">

      <#if auth?has_content && auth.showTryAnotherWayLink()>
        <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post" novalidate="novalidate">
          <input type="hidden" name="tryAnotherWay" value="on"/>
          <button id="try-another-way" type="submit" class="${properties.kcButtonSecondaryClass} ${properties.kcButtonBlockClass}">
            ${kcSanitize(msg("doTryAnotherWay"))?no_esc}
          </button>
        </form>
      </#if>
    </div>

    <#if displayInfo>
      <div id="kc-info" class="odh-footer">
        <#nested "info">
      </div>
    </#if>
  </div>
</main>
</body>
</html>
</#macro>
