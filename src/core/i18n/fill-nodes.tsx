import React, { Fragment, ReactNode } from 'react';

/**
 * Like `fill`, but the values can be elements, for phrases with a bold name or number inside:
 * `fillNodes(t.account.noOrdersDesc, { phone: <strong>{phone}</strong> })`.
 * Each language keeps its own word order. Unknown `{names}` are left as they are.
 */
export function fillNodes(template: string, values: Record<string, ReactNode>): ReactNode {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    const value = name !== undefined && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : part;
    return <Fragment key={i}>{value}</Fragment>;
  });
}
