<#macro show social>
  <#if realm.password>
    <div class="odh-divider"><span>${msg("identity-provider-login-label")}</span></div>
  </#if>
  <ul id="kc-social-providers" class="${properties.kcFormSocialAccountListClass}">
    <#list social.providers as p>
      <li><a data-once-link data-disabled-class="${properties.kcFormSocialAccountListButtonDisabledClass}" id="social-${p.alias}" class="${properties.kcFormSocialAccountListButtonClass}" href="${p.loginUrl}">${p.displayName!}</a></li>
    </#list>
  </ul>
</#macro>
