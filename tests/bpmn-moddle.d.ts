/** Ce que le test de diffusion utilise de bpmn-moddle, dont le point d'entrée n'a pas de types. */
declare module 'bpmn-moddle' {
  export class BpmnModdle {
    fromXML(xml: string): Promise<{ rootElement: unknown; warnings: { message: string }[] }>;
  }
}
