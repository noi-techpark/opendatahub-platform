<#import "icons.ftl" as icons>

<#-- required is the parent theme's parameter; this theme marks the optional fields instead. -->
<#macro group name label error="" required=false optional=false modifier="" forgotUrl="">
<div class="${properties.kcFormGroupClass} ${modifier}<#if forgotUrl?has_content> odh-field--action</#if>">
    <div class="${properties.kcFormGroupLabelClass}">
        <label for="${name}" class="${properties.kcFormLabelClass}">${label}<#if optional><span class="odh-label__optional"> &middot; ${msg("odhOptional")}</span></#if></label>
    </div>

    <#nested>

    <div id="input-error-container-${name}">
        <#if error?has_content>
            <div class="${properties.kcFormHelperTextClass}" aria-live="polite">
                <div class="${properties.kcInputHelperTextClass}">
                    <div class="${properties.kcInputHelperTextItemClass} ${properties.kcError}" id="input-error-${name}">
                        <span class="${properties.kcInputErrorMessageClass}"><@icons.svg "alert"/>${error}</span>
                    </div>
                </div>
            </div>
        </#if>
    </div>

    <#if forgotUrl?has_content>
        <a class="odh-link odh-field__action" href="${forgotUrl}">${msg("doForgotPassword")}</a>
    </#if>
</div>
</#macro>

<#macro errorIcon error="">
  <#if error?has_content>
    <span class="${properties.kcFormControlUtilClass}"><@icons.svg "alert"/></span>
  </#if>
</#macro>

<#macro input name label value="" optional=false required=false autocomplete="off" fieldName=name error=kcSanitize(messagesPerField.get(fieldName))?no_esc autofocus=false invalid=false type="text" modifier="">
  <@group name=name label=label error=error optional=optional modifier=modifier>
    <span class="${properties.kcInputClass}<#if error?has_content || invalid> ${properties.kcError}</#if>">
        <input id="${name}" name="${name}" value="${value}" type="${type}" autocomplete="${autocomplete}" <#if autofocus>autofocus</#if>
                <#if error?has_content || invalid>aria-invalid="true"</#if>
                <#if error?has_content>aria-describedby="input-error-${name}"<#elseif invalid>aria-describedby="kc-message"</#if>/>
    </span>
  </@group>
</#macro>

<#macro password name label value="" optional=false required=false forgotPassword=false fieldName=name error=kcSanitize(messagesPerField.get(fieldName))?no_esc autocomplete="off" autofocus=false invalid=false modifier="">
  <@group name=name label=label error=error optional=optional modifier=modifier forgotUrl=forgotPassword?then(url.loginResetCredentialsUrl, "")>
    <span class="${properties.kcInputClass} odh-input--password<#if error?has_content || invalid> ${properties.kcError}</#if>">
      <input id="${name}" name="${name}" value="${value}" type="password" autocomplete="${autocomplete}" <#if autofocus>autofocus</#if>
              <#if error?has_content || invalid>aria-invalid="true"</#if>
              <#if error?has_content>aria-describedby="input-error-${name}"<#elseif invalid>aria-describedby="kc-message"</#if>/>
      <button class="${properties.kcFormPasswordVisibilityButtonClass}" type="button" aria-label="${msg('showPassword')}"
              aria-controls="${name}" data-password-toggle
              data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}" id="${name}-show-password">
          <span class="odh-eye odh-eye--show"><@icons.svg "eye"/></span>
          <span class="odh-eye odh-eye--hide"><@icons.svg "eye-off"/></span>
      </button>
    </span>
    <#nested>
  </@group>
</#macro>

<#macro checkbox name label value=false required=false>
  <div class="${properties.kcCheckboxClass}">
    <label for="${name}" class="${properties.kcCheckboxLabelClass}">
      <input class="${properties.kcCheckboxInputClass}" type="checkbox" id="${name}" name="${name}" <#if value>checked</#if>/>
      <span>${label}</span>
    </label>
  </div>
</#macro>
