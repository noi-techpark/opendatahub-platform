<#import "template.ftl" as layout>
<#import "icons.ftl" as icons>
<#import "buttons.ftl" as buttons>
<@layout.registrationLayout displayInfo=!isAppInitiatedAction??; section>
    <#if section = "header">
        <span class="odh-mark"><@icons.svg "mail"/></span>
        ${msg("emailVerifyTitle")}
    <#elseif section = "form">
        <p class="odh-lead">
            <#if verifyEmail??>
                ${msg("emailVerifyInstruction1",verifyEmail)}
            <#else>
                ${msg("emailVerifyInstruction4",user.email)}
            </#if>
        </p>
        <#if isAppInitiatedAction??>
            <form id="kc-verify-email-form" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post">
                <@buttons.actionGroup horizontal=true>
                    <#if verifyEmail??>
                        <@buttons.button id="kc-submit" label="emailVerifyResend" class=["kcButtonSecondaryClass"]/>
                    <#else>
                        <@buttons.button id="kc-submit" label="emailVerifySend" class=["kcButtonPrimaryClass"]/>
                    </#if>
                    <@buttons.button id="kc-cancel" label="doCancel" name="cancel-aia" class=["kcButtonSecondaryClass"] formnovalidate="formnovalidate"/>
                </@buttons.actionGroup>
            </form>
        </#if>
    <#elseif section = "info">
        <p>${msg("odhVerifyDidNotArrive")} <a href="${url.loginAction}">${msg("odhResendLink")}</a></p>
    </#if>
</@layout.registrationLayout>
