import { defineCustomElement } from 'vue'
import SearchElement from './SearchElement.ce.vue'

export const tagName = 'odh-search'

export const OdhSearch = defineCustomElement(SearchElement)

if (!customElements.get(tagName)) customElements.define(tagName, OdhSearch)
