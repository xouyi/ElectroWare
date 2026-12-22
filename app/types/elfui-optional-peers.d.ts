// @xouyi/elfui 1.x ships its source, and its chart and carousel components import optional peers this app does not
// install (and never renders). These untyped stand-ins let vue-tsc check the package without them.
/* eslint-disable @typescript-eslint/no-explicit-any */
declare module 'embla-carousel-vue' {
  export type EmblaCarouselVueType = [any, { value: any }]
  const emblaCarouselVue: (options?: any, plugins?: any) => any
  export default emblaCarouselVue
}
declare module '@unovis/vue'
declare module '@unovis/ts'
