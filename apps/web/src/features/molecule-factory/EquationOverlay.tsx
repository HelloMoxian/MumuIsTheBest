import { LocalizedLines } from "../../shared/experience";
import { OPERATIONS } from "./conditions";
import type { AssemblyEquation } from "./equation";

export function EquationOverlay({ equation }: { equation: AssemblyEquation }) {
  const { inputs, target, conditions, product } = equation;
  return (
    <div className="factory-equation" role="status" aria-atomic="true">
      <div className="factory-equation-inputs">
        <small>原料</small>
        <strong data-no-ui-translation>
          {inputs.map((term, index) => (
            <span key={index}>{index > 0 && <b> + </b>}{term}</span>
          ))}
        </strong>
      </div>
      <div className="factory-equation-route">
        <small className="sr-only">反应条件</small>
        <div>{conditions.map(({ key, value }, index) => (
          <span key={key}>{index > 0 && " + "}<span>{OPERATIONS[key]}</span>{value && " " + value}</span>
        ))}</div>
        <span className="factory-equation-arrow">→</span>
      </div>
      <div className="factory-equation-result">
        <small><span className="sr-only">产物</span>{"nameEnglish" in target
          ? <LocalizedLines zh={target.name} en={target.nameEnglish} /> : target.name}</small>
        <strong data-no-ui-translation>
          {product.split(/(?=[A-Z])/).map((part, index) => <span key={index}>{index > 0 && <wbr />}{part}</span>)}
        </strong>
      </div>
    </div>
  );
}
