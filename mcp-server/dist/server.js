#!/usr/bin/env node
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ajv/dist/compile/codegen/code.js
var require_code = __commonJS({
  "node_modules/ajv/dist/compile/codegen/code.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.regexpCode = exports.getEsmExportName = exports.getProperty = exports.safeStringify = exports.stringify = exports.strConcat = exports.addCodeArg = exports.str = exports._ = exports.nil = exports._Code = exports.Name = exports.IDENTIFIER = exports._CodeOrName = void 0;
    var _CodeOrName = class {
    };
    exports._CodeOrName = _CodeOrName;
    exports.IDENTIFIER = /^[a-z$_][a-z$_0-9]*$/i;
    var Name = class extends _CodeOrName {
      constructor(s) {
        super();
        if (!exports.IDENTIFIER.test(s))
          throw new Error("CodeGen: name must be a valid identifier");
        this.str = s;
      }
      toString() {
        return this.str;
      }
      emptyStr() {
        return false;
      }
      get names() {
        return { [this.str]: 1 };
      }
    };
    exports.Name = Name;
    var _Code = class extends _CodeOrName {
      constructor(code) {
        super();
        this._items = typeof code === "string" ? [code] : code;
      }
      toString() {
        return this.str;
      }
      emptyStr() {
        if (this._items.length > 1)
          return false;
        const item = this._items[0];
        return item === "" || item === '""';
      }
      get str() {
        var _a3;
        return (_a3 = this._str) !== null && _a3 !== void 0 ? _a3 : this._str = this._items.reduce((s, c) => `${s}${c}`, "");
      }
      get names() {
        var _a3;
        return (_a3 = this._names) !== null && _a3 !== void 0 ? _a3 : this._names = this._items.reduce((names, c) => {
          if (c instanceof Name)
            names[c.str] = (names[c.str] || 0) + 1;
          return names;
        }, {});
      }
    };
    exports._Code = _Code;
    exports.nil = new _Code("");
    function _(strs, ...args) {
      const code = [strs[0]];
      let i = 0;
      while (i < args.length) {
        addCodeArg(code, args[i]);
        code.push(strs[++i]);
      }
      return new _Code(code);
    }
    exports._ = _;
    var plus = new _Code("+");
    function str(strs, ...args) {
      const expr = [safeStringify(strs[0])];
      let i = 0;
      while (i < args.length) {
        expr.push(plus);
        addCodeArg(expr, args[i]);
        expr.push(plus, safeStringify(strs[++i]));
      }
      optimize(expr);
      return new _Code(expr);
    }
    exports.str = str;
    function addCodeArg(code, arg) {
      if (arg instanceof _Code)
        code.push(...arg._items);
      else if (arg instanceof Name)
        code.push(arg);
      else
        code.push(interpolate(arg));
    }
    exports.addCodeArg = addCodeArg;
    function optimize(expr) {
      let i = 1;
      while (i < expr.length - 1) {
        if (expr[i] === plus) {
          const res = mergeExprItems(expr[i - 1], expr[i + 1]);
          if (res !== void 0) {
            expr.splice(i - 1, 3, res);
            continue;
          }
          expr[i++] = "+";
        }
        i++;
      }
    }
    function mergeExprItems(a, b) {
      if (b === '""')
        return a;
      if (a === '""')
        return b;
      if (typeof a == "string") {
        if (b instanceof Name || a[a.length - 1] !== '"')
          return;
        if (typeof b != "string")
          return `${a.slice(0, -1)}${b}"`;
        if (b[0] === '"')
          return a.slice(0, -1) + b.slice(1);
        return;
      }
      if (typeof b == "string" && b[0] === '"' && !(a instanceof Name))
        return `"${a}${b.slice(1)}`;
      return;
    }
    function strConcat(c1, c2) {
      return c2.emptyStr() ? c1 : c1.emptyStr() ? c2 : str`${c1}${c2}`;
    }
    exports.strConcat = strConcat;
    function interpolate(x) {
      return typeof x == "number" || typeof x == "boolean" || x === null ? x : safeStringify(Array.isArray(x) ? x.join(",") : x);
    }
    function stringify(x) {
      return new _Code(safeStringify(x));
    }
    exports.stringify = stringify;
    function safeStringify(x) {
      return JSON.stringify(x).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    }
    exports.safeStringify = safeStringify;
    function getProperty(key) {
      return typeof key == "string" && exports.IDENTIFIER.test(key) ? new _Code(`.${key}`) : _`[${key}]`;
    }
    exports.getProperty = getProperty;
    function getEsmExportName(key) {
      if (typeof key == "string" && exports.IDENTIFIER.test(key)) {
        return new _Code(`${key}`);
      }
      throw new Error(`CodeGen: invalid export name: ${key}, use explicit $id name mapping`);
    }
    exports.getEsmExportName = getEsmExportName;
    function regexpCode(rx) {
      return new _Code(rx.toString());
    }
    exports.regexpCode = regexpCode;
  }
});

// node_modules/ajv/dist/compile/codegen/scope.js
var require_scope = __commonJS({
  "node_modules/ajv/dist/compile/codegen/scope.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.ValueScope = exports.ValueScopeName = exports.Scope = exports.varKinds = exports.UsedValueState = void 0;
    var code_1 = require_code();
    var ValueError = class extends Error {
      constructor(name) {
        super(`CodeGen: "code" for ${name} not defined`);
        this.value = name.value;
      }
    };
    var UsedValueState;
    (function(UsedValueState2) {
      UsedValueState2[UsedValueState2["Started"] = 0] = "Started";
      UsedValueState2[UsedValueState2["Completed"] = 1] = "Completed";
    })(UsedValueState || (exports.UsedValueState = UsedValueState = {}));
    exports.varKinds = {
      const: new code_1.Name("const"),
      let: new code_1.Name("let"),
      var: new code_1.Name("var")
    };
    var Scope = class {
      constructor({ prefixes, parent } = {}) {
        this._names = {};
        this._prefixes = prefixes;
        this._parent = parent;
      }
      toName(nameOrPrefix) {
        return nameOrPrefix instanceof code_1.Name ? nameOrPrefix : this.name(nameOrPrefix);
      }
      name(prefix) {
        return new code_1.Name(this._newName(prefix));
      }
      _newName(prefix) {
        const ng = this._names[prefix] || this._nameGroup(prefix);
        return `${prefix}${ng.index++}`;
      }
      _nameGroup(prefix) {
        var _a3, _b;
        if (((_b = (_a3 = this._parent) === null || _a3 === void 0 ? void 0 : _a3._prefixes) === null || _b === void 0 ? void 0 : _b.has(prefix)) || this._prefixes && !this._prefixes.has(prefix)) {
          throw new Error(`CodeGen: prefix "${prefix}" is not allowed in this scope`);
        }
        return this._names[prefix] = { prefix, index: 0 };
      }
    };
    exports.Scope = Scope;
    var ValueScopeName = class extends code_1.Name {
      constructor(prefix, nameStr) {
        super(nameStr);
        this.prefix = prefix;
      }
      setValue(value, { property, itemIndex }) {
        this.value = value;
        this.scopePath = (0, code_1._)`.${new code_1.Name(property)}[${itemIndex}]`;
      }
    };
    exports.ValueScopeName = ValueScopeName;
    var line = (0, code_1._)`\n`;
    var ValueScope = class extends Scope {
      constructor(opts) {
        super(opts);
        this._values = {};
        this._scope = opts.scope;
        this.opts = { ...opts, _n: opts.lines ? line : code_1.nil };
      }
      get() {
        return this._scope;
      }
      name(prefix) {
        return new ValueScopeName(prefix, this._newName(prefix));
      }
      value(nameOrPrefix, value) {
        var _a3;
        if (value.ref === void 0)
          throw new Error("CodeGen: ref must be passed in value");
        const name = this.toName(nameOrPrefix);
        const { prefix } = name;
        const valueKey = (_a3 = value.key) !== null && _a3 !== void 0 ? _a3 : value.ref;
        let vs = this._values[prefix];
        if (vs) {
          const _name = vs.get(valueKey);
          if (_name)
            return _name;
        } else {
          vs = this._values[prefix] = /* @__PURE__ */ new Map();
        }
        vs.set(valueKey, name);
        const s = this._scope[prefix] || (this._scope[prefix] = []);
        const itemIndex = s.length;
        s[itemIndex] = value.ref;
        name.setValue(value, { property: prefix, itemIndex });
        return name;
      }
      getValue(prefix, keyOrRef) {
        const vs = this._values[prefix];
        if (!vs)
          return;
        return vs.get(keyOrRef);
      }
      scopeRefs(scopeName, values = this._values) {
        return this._reduceValues(values, (name) => {
          if (name.scopePath === void 0)
            throw new Error(`CodeGen: name "${name}" has no value`);
          return (0, code_1._)`${scopeName}${name.scopePath}`;
        });
      }
      scopeCode(values = this._values, usedValues, getCode) {
        return this._reduceValues(values, (name) => {
          if (name.value === void 0)
            throw new Error(`CodeGen: name "${name}" has no value`);
          return name.value.code;
        }, usedValues, getCode);
      }
      _reduceValues(values, valueCode, usedValues = {}, getCode) {
        let code = code_1.nil;
        for (const prefix in values) {
          const vs = values[prefix];
          if (!vs)
            continue;
          const nameSet = usedValues[prefix] = usedValues[prefix] || /* @__PURE__ */ new Map();
          vs.forEach((name) => {
            if (nameSet.has(name))
              return;
            nameSet.set(name, UsedValueState.Started);
            let c = valueCode(name);
            if (c) {
              const def = this.opts.es5 ? exports.varKinds.var : exports.varKinds.const;
              code = (0, code_1._)`${code}${def} ${name} = ${c};${this.opts._n}`;
            } else if (c = getCode === null || getCode === void 0 ? void 0 : getCode(name)) {
              code = (0, code_1._)`${code}${c}${this.opts._n}`;
            } else {
              throw new ValueError(name);
            }
            nameSet.set(name, UsedValueState.Completed);
          });
        }
        return code;
      }
    };
    exports.ValueScope = ValueScope;
  }
});

// node_modules/ajv/dist/compile/codegen/index.js
var require_codegen = __commonJS({
  "node_modules/ajv/dist/compile/codegen/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.or = exports.and = exports.not = exports.CodeGen = exports.operators = exports.varKinds = exports.ValueScopeName = exports.ValueScope = exports.Scope = exports.Name = exports.regexpCode = exports.stringify = exports.getProperty = exports.nil = exports.strConcat = exports.str = exports._ = void 0;
    var code_1 = require_code();
    var scope_1 = require_scope();
    var code_2 = require_code();
    Object.defineProperty(exports, "_", { enumerable: true, get: function() {
      return code_2._;
    } });
    Object.defineProperty(exports, "str", { enumerable: true, get: function() {
      return code_2.str;
    } });
    Object.defineProperty(exports, "strConcat", { enumerable: true, get: function() {
      return code_2.strConcat;
    } });
    Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
      return code_2.nil;
    } });
    Object.defineProperty(exports, "getProperty", { enumerable: true, get: function() {
      return code_2.getProperty;
    } });
    Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
      return code_2.stringify;
    } });
    Object.defineProperty(exports, "regexpCode", { enumerable: true, get: function() {
      return code_2.regexpCode;
    } });
    Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
      return code_2.Name;
    } });
    var scope_2 = require_scope();
    Object.defineProperty(exports, "Scope", { enumerable: true, get: function() {
      return scope_2.Scope;
    } });
    Object.defineProperty(exports, "ValueScope", { enumerable: true, get: function() {
      return scope_2.ValueScope;
    } });
    Object.defineProperty(exports, "ValueScopeName", { enumerable: true, get: function() {
      return scope_2.ValueScopeName;
    } });
    Object.defineProperty(exports, "varKinds", { enumerable: true, get: function() {
      return scope_2.varKinds;
    } });
    exports.operators = {
      GT: new code_1._Code(">"),
      GTE: new code_1._Code(">="),
      LT: new code_1._Code("<"),
      LTE: new code_1._Code("<="),
      EQ: new code_1._Code("==="),
      NEQ: new code_1._Code("!=="),
      NOT: new code_1._Code("!"),
      OR: new code_1._Code("||"),
      AND: new code_1._Code("&&"),
      ADD: new code_1._Code("+")
    };
    var Node = class {
      optimizeNodes() {
        return this;
      }
      optimizeNames(_names, _constants) {
        return this;
      }
    };
    var Def = class extends Node {
      constructor(varKind, name, rhs) {
        super();
        this.varKind = varKind;
        this.name = name;
        this.rhs = rhs;
      }
      render({ es5, _n }) {
        const varKind = es5 ? scope_1.varKinds.var : this.varKind;
        const rhs = this.rhs === void 0 ? "" : ` = ${this.rhs}`;
        return `${varKind} ${this.name}${rhs};` + _n;
      }
      optimizeNames(names, constants) {
        if (!names[this.name.str])
          return;
        if (this.rhs)
          this.rhs = optimizeExpr(this.rhs, names, constants);
        return this;
      }
      get names() {
        return this.rhs instanceof code_1._CodeOrName ? this.rhs.names : {};
      }
    };
    var Assign = class extends Node {
      constructor(lhs, rhs, sideEffects) {
        super();
        this.lhs = lhs;
        this.rhs = rhs;
        this.sideEffects = sideEffects;
      }
      render({ _n }) {
        return `${this.lhs} = ${this.rhs};` + _n;
      }
      optimizeNames(names, constants) {
        if (this.lhs instanceof code_1.Name && !names[this.lhs.str] && !this.sideEffects)
          return;
        this.rhs = optimizeExpr(this.rhs, names, constants);
        return this;
      }
      get names() {
        const names = this.lhs instanceof code_1.Name ? {} : { ...this.lhs.names };
        return addExprNames(names, this.rhs);
      }
    };
    var AssignOp = class extends Assign {
      constructor(lhs, op, rhs, sideEffects) {
        super(lhs, rhs, sideEffects);
        this.op = op;
      }
      render({ _n }) {
        return `${this.lhs} ${this.op}= ${this.rhs};` + _n;
      }
    };
    var Label = class extends Node {
      constructor(label) {
        super();
        this.label = label;
        this.names = {};
      }
      render({ _n }) {
        return `${this.label}:` + _n;
      }
    };
    var Break = class extends Node {
      constructor(label) {
        super();
        this.label = label;
        this.names = {};
      }
      render({ _n }) {
        const label = this.label ? ` ${this.label}` : "";
        return `break${label};` + _n;
      }
    };
    var Throw = class extends Node {
      constructor(error2) {
        super();
        this.error = error2;
      }
      render({ _n }) {
        return `throw ${this.error};` + _n;
      }
      get names() {
        return this.error.names;
      }
    };
    var AnyCode = class extends Node {
      constructor(code) {
        super();
        this.code = code;
      }
      render({ _n }) {
        return `${this.code};` + _n;
      }
      optimizeNodes() {
        return `${this.code}` ? this : void 0;
      }
      optimizeNames(names, constants) {
        this.code = optimizeExpr(this.code, names, constants);
        return this;
      }
      get names() {
        return this.code instanceof code_1._CodeOrName ? this.code.names : {};
      }
    };
    var ParentNode = class extends Node {
      constructor(nodes = []) {
        super();
        this.nodes = nodes;
      }
      render(opts) {
        return this.nodes.reduce((code, n) => code + n.render(opts), "");
      }
      optimizeNodes() {
        const { nodes } = this;
        let i = nodes.length;
        while (i--) {
          const n = nodes[i].optimizeNodes();
          if (Array.isArray(n))
            nodes.splice(i, 1, ...n);
          else if (n)
            nodes[i] = n;
          else
            nodes.splice(i, 1);
        }
        return nodes.length > 0 ? this : void 0;
      }
      optimizeNames(names, constants) {
        const { nodes } = this;
        let i = nodes.length;
        while (i--) {
          const n = nodes[i];
          if (n.optimizeNames(names, constants))
            continue;
          subtractNames(names, n.names);
          nodes.splice(i, 1);
        }
        return nodes.length > 0 ? this : void 0;
      }
      get names() {
        return this.nodes.reduce((names, n) => addNames(names, n.names), {});
      }
    };
    var BlockNode = class extends ParentNode {
      render(opts) {
        return "{" + opts._n + super.render(opts) + "}" + opts._n;
      }
    };
    var Root = class extends ParentNode {
    };
    var Else = class extends BlockNode {
    };
    Else.kind = "else";
    var If = class _If extends BlockNode {
      constructor(condition, nodes) {
        super(nodes);
        this.condition = condition;
      }
      render(opts) {
        let code = `if(${this.condition})` + super.render(opts);
        if (this.else)
          code += "else " + this.else.render(opts);
        return code;
      }
      optimizeNodes() {
        super.optimizeNodes();
        const cond = this.condition;
        if (cond === true)
          return this.nodes;
        let e = this.else;
        if (e) {
          const ns = e.optimizeNodes();
          e = this.else = Array.isArray(ns) ? new Else(ns) : ns;
        }
        if (e) {
          if (cond === false)
            return e instanceof _If ? e : e.nodes;
          if (this.nodes.length)
            return this;
          return new _If(not(cond), e instanceof _If ? [e] : e.nodes);
        }
        if (cond === false || !this.nodes.length)
          return void 0;
        return this;
      }
      optimizeNames(names, constants) {
        var _a3;
        this.else = (_a3 = this.else) === null || _a3 === void 0 ? void 0 : _a3.optimizeNames(names, constants);
        if (!(super.optimizeNames(names, constants) || this.else))
          return;
        this.condition = optimizeExpr(this.condition, names, constants);
        return this;
      }
      get names() {
        const names = super.names;
        addExprNames(names, this.condition);
        if (this.else)
          addNames(names, this.else.names);
        return names;
      }
    };
    If.kind = "if";
    var For = class extends BlockNode {
    };
    For.kind = "for";
    var ForLoop = class extends For {
      constructor(iteration) {
        super();
        this.iteration = iteration;
      }
      render(opts) {
        return `for(${this.iteration})` + super.render(opts);
      }
      optimizeNames(names, constants) {
        if (!super.optimizeNames(names, constants))
          return;
        this.iteration = optimizeExpr(this.iteration, names, constants);
        return this;
      }
      get names() {
        return addNames(super.names, this.iteration.names);
      }
    };
    var ForRange = class extends For {
      constructor(varKind, name, from, to) {
        super();
        this.varKind = varKind;
        this.name = name;
        this.from = from;
        this.to = to;
      }
      render(opts) {
        const varKind = opts.es5 ? scope_1.varKinds.var : this.varKind;
        const { name, from, to } = this;
        return `for(${varKind} ${name}=${from}; ${name}<${to}; ${name}++)` + super.render(opts);
      }
      get names() {
        const names = addExprNames(super.names, this.from);
        return addExprNames(names, this.to);
      }
    };
    var ForIter = class extends For {
      constructor(loop, varKind, name, iterable) {
        super();
        this.loop = loop;
        this.varKind = varKind;
        this.name = name;
        this.iterable = iterable;
      }
      render(opts) {
        return `for(${this.varKind} ${this.name} ${this.loop} ${this.iterable})` + super.render(opts);
      }
      optimizeNames(names, constants) {
        if (!super.optimizeNames(names, constants))
          return;
        this.iterable = optimizeExpr(this.iterable, names, constants);
        return this;
      }
      get names() {
        return addNames(super.names, this.iterable.names);
      }
    };
    var Func = class extends BlockNode {
      constructor(name, args, async) {
        super();
        this.name = name;
        this.args = args;
        this.async = async;
      }
      render(opts) {
        const _async = this.async ? "async " : "";
        return `${_async}function ${this.name}(${this.args})` + super.render(opts);
      }
    };
    Func.kind = "func";
    var Return = class extends ParentNode {
      render(opts) {
        return "return " + super.render(opts);
      }
    };
    Return.kind = "return";
    var Try = class extends BlockNode {
      render(opts) {
        let code = "try" + super.render(opts);
        if (this.catch)
          code += this.catch.render(opts);
        if (this.finally)
          code += this.finally.render(opts);
        return code;
      }
      optimizeNodes() {
        var _a3, _b;
        super.optimizeNodes();
        (_a3 = this.catch) === null || _a3 === void 0 ? void 0 : _a3.optimizeNodes();
        (_b = this.finally) === null || _b === void 0 ? void 0 : _b.optimizeNodes();
        return this;
      }
      optimizeNames(names, constants) {
        var _a3, _b;
        super.optimizeNames(names, constants);
        (_a3 = this.catch) === null || _a3 === void 0 ? void 0 : _a3.optimizeNames(names, constants);
        (_b = this.finally) === null || _b === void 0 ? void 0 : _b.optimizeNames(names, constants);
        return this;
      }
      get names() {
        const names = super.names;
        if (this.catch)
          addNames(names, this.catch.names);
        if (this.finally)
          addNames(names, this.finally.names);
        return names;
      }
    };
    var Catch = class extends BlockNode {
      constructor(error2) {
        super();
        this.error = error2;
      }
      render(opts) {
        return `catch(${this.error})` + super.render(opts);
      }
    };
    Catch.kind = "catch";
    var Finally = class extends BlockNode {
      render(opts) {
        return "finally" + super.render(opts);
      }
    };
    Finally.kind = "finally";
    var CodeGen = class {
      constructor(extScope, opts = {}) {
        this._values = {};
        this._blockStarts = [];
        this._constants = {};
        this.opts = { ...opts, _n: opts.lines ? "\n" : "" };
        this._extScope = extScope;
        this._scope = new scope_1.Scope({ parent: extScope });
        this._nodes = [new Root()];
      }
      toString() {
        return this._root.render(this.opts);
      }
      // returns unique name in the internal scope
      name(prefix) {
        return this._scope.name(prefix);
      }
      // reserves unique name in the external scope
      scopeName(prefix) {
        return this._extScope.name(prefix);
      }
      // reserves unique name in the external scope and assigns value to it
      scopeValue(prefixOrName, value) {
        const name = this._extScope.value(prefixOrName, value);
        const vs = this._values[name.prefix] || (this._values[name.prefix] = /* @__PURE__ */ new Set());
        vs.add(name);
        return name;
      }
      getScopeValue(prefix, keyOrRef) {
        return this._extScope.getValue(prefix, keyOrRef);
      }
      // return code that assigns values in the external scope to the names that are used internally
      // (same names that were returned by gen.scopeName or gen.scopeValue)
      scopeRefs(scopeName) {
        return this._extScope.scopeRefs(scopeName, this._values);
      }
      scopeCode() {
        return this._extScope.scopeCode(this._values);
      }
      _def(varKind, nameOrPrefix, rhs, constant) {
        const name = this._scope.toName(nameOrPrefix);
        if (rhs !== void 0 && constant)
          this._constants[name.str] = rhs;
        this._leafNode(new Def(varKind, name, rhs));
        return name;
      }
      // `const` declaration (`var` in es5 mode)
      const(nameOrPrefix, rhs, _constant) {
        return this._def(scope_1.varKinds.const, nameOrPrefix, rhs, _constant);
      }
      // `let` declaration with optional assignment (`var` in es5 mode)
      let(nameOrPrefix, rhs, _constant) {
        return this._def(scope_1.varKinds.let, nameOrPrefix, rhs, _constant);
      }
      // `var` declaration with optional assignment
      var(nameOrPrefix, rhs, _constant) {
        return this._def(scope_1.varKinds.var, nameOrPrefix, rhs, _constant);
      }
      // assignment code
      assign(lhs, rhs, sideEffects) {
        return this._leafNode(new Assign(lhs, rhs, sideEffects));
      }
      // `+=` code
      add(lhs, rhs) {
        return this._leafNode(new AssignOp(lhs, exports.operators.ADD, rhs));
      }
      // appends passed SafeExpr to code or executes Block
      code(c) {
        if (typeof c == "function")
          c();
        else if (c !== code_1.nil)
          this._leafNode(new AnyCode(c));
        return this;
      }
      // returns code for object literal for the passed argument list of key-value pairs
      object(...keyValues) {
        const code = ["{"];
        for (const [key, value] of keyValues) {
          if (code.length > 1)
            code.push(",");
          code.push(key);
          if (key !== value || this.opts.es5) {
            code.push(":");
            (0, code_1.addCodeArg)(code, value);
          }
        }
        code.push("}");
        return new code_1._Code(code);
      }
      // `if` clause (or statement if `thenBody` and, optionally, `elseBody` are passed)
      if(condition, thenBody, elseBody) {
        this._blockNode(new If(condition));
        if (thenBody && elseBody) {
          this.code(thenBody).else().code(elseBody).endIf();
        } else if (thenBody) {
          this.code(thenBody).endIf();
        } else if (elseBody) {
          throw new Error('CodeGen: "else" body without "then" body');
        }
        return this;
      }
      // `else if` clause - invalid without `if` or after `else` clauses
      elseIf(condition) {
        return this._elseNode(new If(condition));
      }
      // `else` clause - only valid after `if` or `else if` clauses
      else() {
        return this._elseNode(new Else());
      }
      // end `if` statement (needed if gen.if was used only with condition)
      endIf() {
        return this._endBlockNode(If, Else);
      }
      _for(node, forBody) {
        this._blockNode(node);
        if (forBody)
          this.code(forBody).endFor();
        return this;
      }
      // a generic `for` clause (or statement if `forBody` is passed)
      for(iteration, forBody) {
        return this._for(new ForLoop(iteration), forBody);
      }
      // `for` statement for a range of values
      forRange(nameOrPrefix, from, to, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.let) {
        const name = this._scope.toName(nameOrPrefix);
        return this._for(new ForRange(varKind, name, from, to), () => forBody(name));
      }
      // `for-of` statement (in es5 mode replace with a normal for loop)
      forOf(nameOrPrefix, iterable, forBody, varKind = scope_1.varKinds.const) {
        const name = this._scope.toName(nameOrPrefix);
        if (this.opts.es5) {
          const arr = iterable instanceof code_1.Name ? iterable : this.var("_arr", iterable);
          return this.forRange("_i", 0, (0, code_1._)`${arr}.length`, (i) => {
            this.var(name, (0, code_1._)`${arr}[${i}]`);
            forBody(name);
          });
        }
        return this._for(new ForIter("of", varKind, name, iterable), () => forBody(name));
      }
      // `for-in` statement.
      // With option `ownProperties` replaced with a `for-of` loop for object keys
      forIn(nameOrPrefix, obj, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.const) {
        if (this.opts.ownProperties) {
          return this.forOf(nameOrPrefix, (0, code_1._)`Object.keys(${obj})`, forBody);
        }
        const name = this._scope.toName(nameOrPrefix);
        return this._for(new ForIter("in", varKind, name, obj), () => forBody(name));
      }
      // end `for` loop
      endFor() {
        return this._endBlockNode(For);
      }
      // `label` statement
      label(label) {
        return this._leafNode(new Label(label));
      }
      // `break` statement
      break(label) {
        return this._leafNode(new Break(label));
      }
      // `return` statement
      return(value) {
        const node = new Return();
        this._blockNode(node);
        this.code(value);
        if (node.nodes.length !== 1)
          throw new Error('CodeGen: "return" should have one node');
        return this._endBlockNode(Return);
      }
      // `try` statement
      try(tryBody, catchCode, finallyCode) {
        if (!catchCode && !finallyCode)
          throw new Error('CodeGen: "try" without "catch" and "finally"');
        const node = new Try();
        this._blockNode(node);
        this.code(tryBody);
        if (catchCode) {
          const error2 = this.name("e");
          this._currNode = node.catch = new Catch(error2);
          catchCode(error2);
        }
        if (finallyCode) {
          this._currNode = node.finally = new Finally();
          this.code(finallyCode);
        }
        return this._endBlockNode(Catch, Finally);
      }
      // `throw` statement
      throw(error2) {
        return this._leafNode(new Throw(error2));
      }
      // start self-balancing block
      block(body, nodeCount) {
        this._blockStarts.push(this._nodes.length);
        if (body)
          this.code(body).endBlock(nodeCount);
        return this;
      }
      // end the current self-balancing block
      endBlock(nodeCount) {
        const len = this._blockStarts.pop();
        if (len === void 0)
          throw new Error("CodeGen: not in self-balancing block");
        const toClose = this._nodes.length - len;
        if (toClose < 0 || nodeCount !== void 0 && toClose !== nodeCount) {
          throw new Error(`CodeGen: wrong number of nodes: ${toClose} vs ${nodeCount} expected`);
        }
        this._nodes.length = len;
        return this;
      }
      // `function` heading (or definition if funcBody is passed)
      func(name, args = code_1.nil, async, funcBody) {
        this._blockNode(new Func(name, args, async));
        if (funcBody)
          this.code(funcBody).endFunc();
        return this;
      }
      // end function definition
      endFunc() {
        return this._endBlockNode(Func);
      }
      optimize(n = 1) {
        while (n-- > 0) {
          this._root.optimizeNodes();
          this._root.optimizeNames(this._root.names, this._constants);
        }
      }
      _leafNode(node) {
        this._currNode.nodes.push(node);
        return this;
      }
      _blockNode(node) {
        this._currNode.nodes.push(node);
        this._nodes.push(node);
      }
      _endBlockNode(N1, N2) {
        const n = this._currNode;
        if (n instanceof N1 || N2 && n instanceof N2) {
          this._nodes.pop();
          return this;
        }
        throw new Error(`CodeGen: not in block "${N2 ? `${N1.kind}/${N2.kind}` : N1.kind}"`);
      }
      _elseNode(node) {
        const n = this._currNode;
        if (!(n instanceof If)) {
          throw new Error('CodeGen: "else" without "if"');
        }
        this._currNode = n.else = node;
        return this;
      }
      get _root() {
        return this._nodes[0];
      }
      get _currNode() {
        const ns = this._nodes;
        return ns[ns.length - 1];
      }
      set _currNode(node) {
        const ns = this._nodes;
        ns[ns.length - 1] = node;
      }
    };
    exports.CodeGen = CodeGen;
    function addNames(names, from) {
      for (const n in from)
        names[n] = (names[n] || 0) + (from[n] || 0);
      return names;
    }
    function addExprNames(names, from) {
      return from instanceof code_1._CodeOrName ? addNames(names, from.names) : names;
    }
    function optimizeExpr(expr, names, constants) {
      if (expr instanceof code_1.Name)
        return replaceName(expr);
      if (!canOptimize(expr))
        return expr;
      return new code_1._Code(expr._items.reduce((items, c) => {
        if (c instanceof code_1.Name)
          c = replaceName(c);
        if (c instanceof code_1._Code)
          items.push(...c._items);
        else
          items.push(c);
        return items;
      }, []));
      function replaceName(n) {
        const c = constants[n.str];
        if (c === void 0 || names[n.str] !== 1)
          return n;
        delete names[n.str];
        return c;
      }
      function canOptimize(e) {
        return e instanceof code_1._Code && e._items.some((c) => c instanceof code_1.Name && names[c.str] === 1 && constants[c.str] !== void 0);
      }
    }
    function subtractNames(names, from) {
      for (const n in from)
        names[n] = (names[n] || 0) - (from[n] || 0);
    }
    function not(x) {
      return typeof x == "boolean" || typeof x == "number" || x === null ? !x : (0, code_1._)`!${par(x)}`;
    }
    exports.not = not;
    var andCode = mappend(exports.operators.AND);
    function and(...args) {
      return args.reduce(andCode);
    }
    exports.and = and;
    var orCode = mappend(exports.operators.OR);
    function or(...args) {
      return args.reduce(orCode);
    }
    exports.or = or;
    function mappend(op) {
      return (x, y) => x === code_1.nil ? y : y === code_1.nil ? x : (0, code_1._)`${par(x)} ${op} ${par(y)}`;
    }
    function par(x) {
      return x instanceof code_1.Name ? x : (0, code_1._)`(${x})`;
    }
  }
});

// node_modules/ajv/dist/compile/util.js
var require_util = __commonJS({
  "node_modules/ajv/dist/compile/util.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.checkStrictMode = exports.getErrorPath = exports.Type = exports.useFunc = exports.setEvaluated = exports.evaluatedPropsToName = exports.mergeEvaluated = exports.eachItem = exports.unescapeJsonPointer = exports.escapeJsonPointer = exports.escapeFragment = exports.unescapeFragment = exports.schemaRefOrVal = exports.schemaHasRulesButRef = exports.schemaHasRules = exports.checkUnknownRules = exports.alwaysValidSchema = exports.toHash = void 0;
    var codegen_1 = require_codegen();
    var code_1 = require_code();
    function toHash(arr) {
      const hash2 = {};
      for (const item of arr)
        hash2[item] = true;
      return hash2;
    }
    exports.toHash = toHash;
    function alwaysValidSchema(it, schema) {
      if (typeof schema == "boolean")
        return schema;
      if (Object.keys(schema).length === 0)
        return true;
      checkUnknownRules(it, schema);
      return !schemaHasRules(schema, it.self.RULES.all);
    }
    exports.alwaysValidSchema = alwaysValidSchema;
    function checkUnknownRules(it, schema = it.schema) {
      const { opts, self } = it;
      if (!opts.strictSchema)
        return;
      if (typeof schema === "boolean")
        return;
      const rules = self.RULES.keywords;
      for (const key in schema) {
        if (!rules[key])
          checkStrictMode(it, `unknown keyword: "${key}"`);
      }
    }
    exports.checkUnknownRules = checkUnknownRules;
    function schemaHasRules(schema, rules) {
      if (typeof schema == "boolean")
        return !schema;
      for (const key in schema)
        if (rules[key])
          return true;
      return false;
    }
    exports.schemaHasRules = schemaHasRules;
    function schemaHasRulesButRef(schema, RULES) {
      if (typeof schema == "boolean")
        return !schema;
      for (const key in schema)
        if (key !== "$ref" && RULES.all[key])
          return true;
      return false;
    }
    exports.schemaHasRulesButRef = schemaHasRulesButRef;
    function schemaRefOrVal({ topSchemaRef, schemaPath }, schema, keyword, $data) {
      if (!$data) {
        if (typeof schema == "number" || typeof schema == "boolean")
          return schema;
        if (typeof schema == "string")
          return (0, codegen_1._)`${schema}`;
      }
      return (0, codegen_1._)`${topSchemaRef}${schemaPath}${(0, codegen_1.getProperty)(keyword)}`;
    }
    exports.schemaRefOrVal = schemaRefOrVal;
    function unescapeFragment(str) {
      return unescapeJsonPointer(decodeURIComponent(str));
    }
    exports.unescapeFragment = unescapeFragment;
    function escapeFragment(str) {
      return encodeURIComponent(escapeJsonPointer(str));
    }
    exports.escapeFragment = escapeFragment;
    function escapeJsonPointer(str) {
      if (typeof str == "number")
        return `${str}`;
      return str.replace(/~/g, "~0").replace(/\//g, "~1");
    }
    exports.escapeJsonPointer = escapeJsonPointer;
    function unescapeJsonPointer(str) {
      return str.replace(/~1/g, "/").replace(/~0/g, "~");
    }
    exports.unescapeJsonPointer = unescapeJsonPointer;
    function eachItem(xs, f) {
      if (Array.isArray(xs)) {
        for (const x of xs)
          f(x);
      } else {
        f(xs);
      }
    }
    exports.eachItem = eachItem;
    function makeMergeEvaluated({ mergeNames, mergeToName, mergeValues: mergeValues2, resultToName }) {
      return (gen, from, to, toName) => {
        const res = to === void 0 ? from : to instanceof codegen_1.Name ? (from instanceof codegen_1.Name ? mergeNames(gen, from, to) : mergeToName(gen, from, to), to) : from instanceof codegen_1.Name ? (mergeToName(gen, to, from), from) : mergeValues2(from, to);
        return toName === codegen_1.Name && !(res instanceof codegen_1.Name) ? resultToName(gen, res) : res;
      };
    }
    exports.mergeEvaluated = {
      props: makeMergeEvaluated({
        mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => {
          gen.if((0, codegen_1._)`${from} === true`, () => gen.assign(to, true), () => gen.assign(to, (0, codegen_1._)`${to} || {}`).code((0, codegen_1._)`Object.assign(${to}, ${from})`));
        }),
        mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => {
          if (from === true) {
            gen.assign(to, true);
          } else {
            gen.assign(to, (0, codegen_1._)`${to} || {}`);
            setEvaluated(gen, to, from);
          }
        }),
        mergeValues: (from, to) => from === true ? true : { ...from, ...to },
        resultToName: evaluatedPropsToName
      }),
      items: makeMergeEvaluated({
        mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => gen.assign(to, (0, codegen_1._)`${from} === true ? true : ${to} > ${from} ? ${to} : ${from}`)),
        mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => gen.assign(to, from === true ? true : (0, codegen_1._)`${to} > ${from} ? ${to} : ${from}`)),
        mergeValues: (from, to) => from === true ? true : Math.max(from, to),
        resultToName: (gen, items) => gen.var("items", items)
      })
    };
    function evaluatedPropsToName(gen, ps) {
      if (ps === true)
        return gen.var("props", true);
      const props = gen.var("props", (0, codegen_1._)`{}`);
      if (ps !== void 0)
        setEvaluated(gen, props, ps);
      return props;
    }
    exports.evaluatedPropsToName = evaluatedPropsToName;
    function setEvaluated(gen, props, ps) {
      Object.keys(ps).forEach((p) => gen.assign((0, codegen_1._)`${props}${(0, codegen_1.getProperty)(p)}`, true));
    }
    exports.setEvaluated = setEvaluated;
    var snippets = {};
    function useFunc(gen, f) {
      return gen.scopeValue("func", {
        ref: f,
        code: snippets[f.code] || (snippets[f.code] = new code_1._Code(f.code))
      });
    }
    exports.useFunc = useFunc;
    var Type;
    (function(Type2) {
      Type2[Type2["Num"] = 0] = "Num";
      Type2[Type2["Str"] = 1] = "Str";
    })(Type || (exports.Type = Type = {}));
    function getErrorPath(dataProp, dataPropType, jsPropertySyntax) {
      if (dataProp instanceof codegen_1.Name) {
        const isNumber = dataPropType === Type.Num;
        return jsPropertySyntax ? isNumber ? (0, codegen_1._)`"[" + ${dataProp} + "]"` : (0, codegen_1._)`"['" + ${dataProp} + "']"` : isNumber ? (0, codegen_1._)`"/" + ${dataProp}` : (0, codegen_1._)`"/" + ${dataProp}.replace(/~/g, "~0").replace(/\\//g, "~1")`;
      }
      return jsPropertySyntax ? (0, codegen_1.getProperty)(dataProp).toString() : "/" + escapeJsonPointer(dataProp);
    }
    exports.getErrorPath = getErrorPath;
    function checkStrictMode(it, msg, mode = it.opts.strictSchema) {
      if (!mode)
        return;
      msg = `strict mode: ${msg}`;
      if (mode === true)
        throw new Error(msg);
      it.self.logger.warn(msg);
    }
    exports.checkStrictMode = checkStrictMode;
  }
});

// node_modules/ajv/dist/compile/names.js
var require_names = __commonJS({
  "node_modules/ajv/dist/compile/names.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var names = {
      // validation function arguments
      data: new codegen_1.Name("data"),
      // data passed to validation function
      // args passed from referencing schema
      valCxt: new codegen_1.Name("valCxt"),
      // validation/data context - should not be used directly, it is destructured to the names below
      instancePath: new codegen_1.Name("instancePath"),
      parentData: new codegen_1.Name("parentData"),
      parentDataProperty: new codegen_1.Name("parentDataProperty"),
      rootData: new codegen_1.Name("rootData"),
      // root data - same as the data passed to the first/top validation function
      dynamicAnchors: new codegen_1.Name("dynamicAnchors"),
      // used to support recursiveRef and dynamicRef
      // function scoped variables
      vErrors: new codegen_1.Name("vErrors"),
      // null or array of validation errors
      errors: new codegen_1.Name("errors"),
      // counter of validation errors
      this: new codegen_1.Name("this"),
      // "globals"
      self: new codegen_1.Name("self"),
      scope: new codegen_1.Name("scope"),
      // JTD serialize/parse name for JSON string and position
      json: new codegen_1.Name("json"),
      jsonPos: new codegen_1.Name("jsonPos"),
      jsonLen: new codegen_1.Name("jsonLen"),
      jsonPart: new codegen_1.Name("jsonPart")
    };
    exports.default = names;
  }
});

// node_modules/ajv/dist/compile/errors.js
var require_errors = __commonJS({
  "node_modules/ajv/dist/compile/errors.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.extendErrors = exports.resetErrorsCount = exports.reportExtraError = exports.reportError = exports.keyword$DataError = exports.keywordError = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var names_1 = require_names();
    exports.keywordError = {
      message: ({ keyword }) => (0, codegen_1.str)`must pass "${keyword}" keyword validation`
    };
    exports.keyword$DataError = {
      message: ({ keyword, schemaType }) => schemaType ? (0, codegen_1.str)`"${keyword}" keyword must be ${schemaType} ($data)` : (0, codegen_1.str)`"${keyword}" keyword is invalid ($data)`
    };
    function reportError(cxt, error2 = exports.keywordError, errorPaths, overrideAllErrors) {
      const { it } = cxt;
      const { gen, compositeRule, allErrors } = it;
      const errObj = errorObjectCode(cxt, error2, errorPaths);
      if (overrideAllErrors !== null && overrideAllErrors !== void 0 ? overrideAllErrors : compositeRule || allErrors) {
        addError(gen, errObj);
      } else {
        returnErrors(it, (0, codegen_1._)`[${errObj}]`);
      }
    }
    exports.reportError = reportError;
    function reportExtraError(cxt, error2 = exports.keywordError, errorPaths) {
      const { it } = cxt;
      const { gen, compositeRule, allErrors } = it;
      const errObj = errorObjectCode(cxt, error2, errorPaths);
      addError(gen, errObj);
      if (!(compositeRule || allErrors)) {
        returnErrors(it, names_1.default.vErrors);
      }
    }
    exports.reportExtraError = reportExtraError;
    function resetErrorsCount(gen, errsCount) {
      gen.assign(names_1.default.errors, errsCount);
      gen.if((0, codegen_1._)`${names_1.default.vErrors} !== null`, () => gen.if(errsCount, () => gen.assign((0, codegen_1._)`${names_1.default.vErrors}.length`, errsCount), () => gen.assign(names_1.default.vErrors, null)));
    }
    exports.resetErrorsCount = resetErrorsCount;
    function extendErrors({ gen, keyword, schemaValue, data, errsCount, it }) {
      if (errsCount === void 0)
        throw new Error("ajv implementation error");
      const err = gen.name("err");
      gen.forRange("i", errsCount, names_1.default.errors, (i) => {
        gen.const(err, (0, codegen_1._)`${names_1.default.vErrors}[${i}]`);
        gen.if((0, codegen_1._)`${err}.instancePath === undefined`, () => gen.assign((0, codegen_1._)`${err}.instancePath`, (0, codegen_1.strConcat)(names_1.default.instancePath, it.errorPath)));
        gen.assign((0, codegen_1._)`${err}.schemaPath`, (0, codegen_1.str)`${it.errSchemaPath}/${keyword}`);
        if (it.opts.verbose) {
          gen.assign((0, codegen_1._)`${err}.schema`, schemaValue);
          gen.assign((0, codegen_1._)`${err}.data`, data);
        }
      });
    }
    exports.extendErrors = extendErrors;
    function addError(gen, errObj) {
      const err = gen.const("err", errObj);
      gen.if((0, codegen_1._)`${names_1.default.vErrors} === null`, () => gen.assign(names_1.default.vErrors, (0, codegen_1._)`[${err}]`), (0, codegen_1._)`${names_1.default.vErrors}.push(${err})`);
      gen.code((0, codegen_1._)`${names_1.default.errors}++`);
    }
    function returnErrors(it, errs) {
      const { gen, validateName, schemaEnv } = it;
      if (schemaEnv.$async) {
        gen.throw((0, codegen_1._)`new ${it.ValidationError}(${errs})`);
      } else {
        gen.assign((0, codegen_1._)`${validateName}.errors`, errs);
        gen.return(false);
      }
    }
    var E = {
      keyword: new codegen_1.Name("keyword"),
      schemaPath: new codegen_1.Name("schemaPath"),
      // also used in JTD errors
      params: new codegen_1.Name("params"),
      propertyName: new codegen_1.Name("propertyName"),
      message: new codegen_1.Name("message"),
      schema: new codegen_1.Name("schema"),
      parentSchema: new codegen_1.Name("parentSchema")
    };
    function errorObjectCode(cxt, error2, errorPaths) {
      const { createErrors } = cxt.it;
      if (createErrors === false)
        return (0, codegen_1._)`{}`;
      return errorObject(cxt, error2, errorPaths);
    }
    function errorObject(cxt, error2, errorPaths = {}) {
      const { gen, it } = cxt;
      const keyValues = [
        errorInstancePath(it, errorPaths),
        errorSchemaPath(cxt, errorPaths)
      ];
      extraErrorProps(cxt, error2, keyValues);
      return gen.object(...keyValues);
    }
    function errorInstancePath({ errorPath }, { instancePath }) {
      const instPath = instancePath ? (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(instancePath, util_1.Type.Str)}` : errorPath;
      return [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, instPath)];
    }
    function errorSchemaPath({ keyword, it: { errSchemaPath } }, { schemaPath, parentSchema }) {
      let schPath = parentSchema ? errSchemaPath : (0, codegen_1.str)`${errSchemaPath}/${keyword}`;
      if (schemaPath) {
        schPath = (0, codegen_1.str)`${schPath}${(0, util_1.getErrorPath)(schemaPath, util_1.Type.Str)}`;
      }
      return [E.schemaPath, schPath];
    }
    function extraErrorProps(cxt, { params, message }, keyValues) {
      const { keyword, data, schemaValue, it } = cxt;
      const { opts, propertyName, topSchemaRef, schemaPath } = it;
      keyValues.push([E.keyword, keyword], [E.params, typeof params == "function" ? params(cxt) : params || (0, codegen_1._)`{}`]);
      if (opts.messages) {
        keyValues.push([E.message, typeof message == "function" ? message(cxt) : message]);
      }
      if (opts.verbose) {
        keyValues.push([E.schema, schemaValue], [E.parentSchema, (0, codegen_1._)`${topSchemaRef}${schemaPath}`], [names_1.default.data, data]);
      }
      if (propertyName)
        keyValues.push([E.propertyName, propertyName]);
    }
  }
});

// node_modules/ajv/dist/compile/validate/boolSchema.js
var require_boolSchema = __commonJS({
  "node_modules/ajv/dist/compile/validate/boolSchema.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.boolOrEmptySchema = exports.topBoolOrEmptySchema = void 0;
    var errors_1 = require_errors();
    var codegen_1 = require_codegen();
    var names_1 = require_names();
    var boolError = {
      message: "boolean schema is false"
    };
    function topBoolOrEmptySchema(it) {
      const { gen, schema, validateName } = it;
      if (schema === false) {
        falseSchemaError(it, false);
      } else if (typeof schema == "object" && schema.$async === true) {
        gen.return(names_1.default.data);
      } else {
        gen.assign((0, codegen_1._)`${validateName}.errors`, null);
        gen.return(true);
      }
    }
    exports.topBoolOrEmptySchema = topBoolOrEmptySchema;
    function boolOrEmptySchema(it, valid) {
      const { gen, schema } = it;
      if (schema === false) {
        gen.var(valid, false);
        falseSchemaError(it);
      } else {
        gen.var(valid, true);
      }
    }
    exports.boolOrEmptySchema = boolOrEmptySchema;
    function falseSchemaError(it, overrideAllErrors) {
      const { gen, data } = it;
      const cxt = {
        gen,
        keyword: "false schema",
        data,
        schema: false,
        schemaCode: false,
        schemaValue: false,
        params: {},
        it
      };
      (0, errors_1.reportError)(cxt, boolError, void 0, overrideAllErrors);
    }
  }
});

// node_modules/ajv/dist/compile/rules.js
var require_rules = __commonJS({
  "node_modules/ajv/dist/compile/rules.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.getRules = exports.isJSONType = void 0;
    var _jsonTypes = ["string", "number", "integer", "boolean", "null", "object", "array"];
    var jsonTypes = new Set(_jsonTypes);
    function isJSONType(x) {
      return typeof x == "string" && jsonTypes.has(x);
    }
    exports.isJSONType = isJSONType;
    function getRules() {
      const groups = {
        number: { type: "number", rules: [] },
        string: { type: "string", rules: [] },
        array: { type: "array", rules: [] },
        object: { type: "object", rules: [] }
      };
      return {
        types: { ...groups, integer: true, boolean: true, null: true },
        rules: [{ rules: [] }, groups.number, groups.string, groups.array, groups.object],
        post: { rules: [] },
        all: {},
        keywords: {}
      };
    }
    exports.getRules = getRules;
  }
});

// node_modules/ajv/dist/compile/validate/applicability.js
var require_applicability = __commonJS({
  "node_modules/ajv/dist/compile/validate/applicability.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.shouldUseRule = exports.shouldUseGroup = exports.schemaHasRulesForType = void 0;
    function schemaHasRulesForType({ schema, self }, type) {
      const group = self.RULES.types[type];
      return group && group !== true && shouldUseGroup(schema, group);
    }
    exports.schemaHasRulesForType = schemaHasRulesForType;
    function shouldUseGroup(schema, group) {
      return group.rules.some((rule) => shouldUseRule(schema, rule));
    }
    exports.shouldUseGroup = shouldUseGroup;
    function shouldUseRule(schema, rule) {
      var _a3;
      return schema[rule.keyword] !== void 0 || ((_a3 = rule.definition.implements) === null || _a3 === void 0 ? void 0 : _a3.some((kwd) => schema[kwd] !== void 0));
    }
    exports.shouldUseRule = shouldUseRule;
  }
});

// node_modules/ajv/dist/compile/validate/dataType.js
var require_dataType = __commonJS({
  "node_modules/ajv/dist/compile/validate/dataType.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.reportTypeError = exports.checkDataTypes = exports.checkDataType = exports.coerceAndCheckDataType = exports.getJSONTypes = exports.getSchemaTypes = exports.DataType = void 0;
    var rules_1 = require_rules();
    var applicability_1 = require_applicability();
    var errors_1 = require_errors();
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var DataType;
    (function(DataType2) {
      DataType2[DataType2["Correct"] = 0] = "Correct";
      DataType2[DataType2["Wrong"] = 1] = "Wrong";
    })(DataType || (exports.DataType = DataType = {}));
    function getSchemaTypes(schema) {
      const types = getJSONTypes(schema.type);
      const hasNull = types.includes("null");
      if (hasNull) {
        if (schema.nullable === false)
          throw new Error("type: null contradicts nullable: false");
      } else {
        if (!types.length && schema.nullable !== void 0) {
          throw new Error('"nullable" cannot be used without "type"');
        }
        if (schema.nullable === true)
          types.push("null");
      }
      return types;
    }
    exports.getSchemaTypes = getSchemaTypes;
    function getJSONTypes(ts) {
      const types = Array.isArray(ts) ? ts : ts ? [ts] : [];
      if (types.every(rules_1.isJSONType))
        return types;
      throw new Error("type must be JSONType or JSONType[]: " + types.join(","));
    }
    exports.getJSONTypes = getJSONTypes;
    function coerceAndCheckDataType(it, types) {
      const { gen, data, opts } = it;
      const coerceTo = coerceToTypes(types, opts.coerceTypes);
      const checkTypes = types.length > 0 && !(coerceTo.length === 0 && types.length === 1 && (0, applicability_1.schemaHasRulesForType)(it, types[0]));
      if (checkTypes) {
        const wrongType = checkDataTypes(types, data, opts.strictNumbers, DataType.Wrong);
        gen.if(wrongType, () => {
          if (coerceTo.length)
            coerceData(it, types, coerceTo);
          else
            reportTypeError(it);
        });
      }
      return checkTypes;
    }
    exports.coerceAndCheckDataType = coerceAndCheckDataType;
    var COERCIBLE = /* @__PURE__ */ new Set(["string", "number", "integer", "boolean", "null"]);
    function coerceToTypes(types, coerceTypes) {
      return coerceTypes ? types.filter((t) => COERCIBLE.has(t) || coerceTypes === "array" && t === "array") : [];
    }
    function coerceData(it, types, coerceTo) {
      const { gen, data, opts } = it;
      const dataType = gen.let("dataType", (0, codegen_1._)`typeof ${data}`);
      const coerced = gen.let("coerced", (0, codegen_1._)`undefined`);
      if (opts.coerceTypes === "array") {
        gen.if((0, codegen_1._)`${dataType} == 'object' && Array.isArray(${data}) && ${data}.length == 1`, () => gen.assign(data, (0, codegen_1._)`${data}[0]`).assign(dataType, (0, codegen_1._)`typeof ${data}`).if(checkDataTypes(types, data, opts.strictNumbers), () => gen.assign(coerced, data)));
      }
      gen.if((0, codegen_1._)`${coerced} !== undefined`);
      for (const t of coerceTo) {
        if (COERCIBLE.has(t) || t === "array" && opts.coerceTypes === "array") {
          coerceSpecificType(t);
        }
      }
      gen.else();
      reportTypeError(it);
      gen.endIf();
      gen.if((0, codegen_1._)`${coerced} !== undefined`, () => {
        gen.assign(data, coerced);
        assignParentData(it, coerced);
      });
      function coerceSpecificType(t) {
        switch (t) {
          case "string":
            gen.elseIf((0, codegen_1._)`${dataType} == "number" || ${dataType} == "boolean"`).assign(coerced, (0, codegen_1._)`"" + ${data}`).elseIf((0, codegen_1._)`${data} === null`).assign(coerced, (0, codegen_1._)`""`);
            return;
          case "number":
            gen.elseIf((0, codegen_1._)`${dataType} == "boolean" || ${data} === null
              || (${dataType} == "string" && ${data} && ${data} == +${data})`).assign(coerced, (0, codegen_1._)`+${data}`);
            return;
          case "integer":
            gen.elseIf((0, codegen_1._)`${dataType} === "boolean" || ${data} === null
              || (${dataType} === "string" && ${data} && ${data} == +${data} && !(${data} % 1))`).assign(coerced, (0, codegen_1._)`+${data}`);
            return;
          case "boolean":
            gen.elseIf((0, codegen_1._)`${data} === "false" || ${data} === 0 || ${data} === null`).assign(coerced, false).elseIf((0, codegen_1._)`${data} === "true" || ${data} === 1`).assign(coerced, true);
            return;
          case "null":
            gen.elseIf((0, codegen_1._)`${data} === "" || ${data} === 0 || ${data} === false`);
            gen.assign(coerced, null);
            return;
          case "array":
            gen.elseIf((0, codegen_1._)`${dataType} === "string" || ${dataType} === "number"
              || ${dataType} === "boolean" || ${data} === null`).assign(coerced, (0, codegen_1._)`[${data}]`);
        }
      }
    }
    function assignParentData({ gen, parentData, parentDataProperty }, expr) {
      gen.if((0, codegen_1._)`${parentData} !== undefined`, () => gen.assign((0, codegen_1._)`${parentData}[${parentDataProperty}]`, expr));
    }
    function checkDataType(dataType, data, strictNums, correct = DataType.Correct) {
      const EQ = correct === DataType.Correct ? codegen_1.operators.EQ : codegen_1.operators.NEQ;
      let cond;
      switch (dataType) {
        case "null":
          return (0, codegen_1._)`${data} ${EQ} null`;
        case "array":
          cond = (0, codegen_1._)`Array.isArray(${data})`;
          break;
        case "object":
          cond = (0, codegen_1._)`${data} && typeof ${data} == "object" && !Array.isArray(${data})`;
          break;
        case "integer":
          cond = numCond((0, codegen_1._)`!(${data} % 1) && !isNaN(${data})`);
          break;
        case "number":
          cond = numCond();
          break;
        default:
          return (0, codegen_1._)`typeof ${data} ${EQ} ${dataType}`;
      }
      return correct === DataType.Correct ? cond : (0, codegen_1.not)(cond);
      function numCond(_cond = codegen_1.nil) {
        return (0, codegen_1.and)((0, codegen_1._)`typeof ${data} == "number"`, _cond, strictNums ? (0, codegen_1._)`isFinite(${data})` : codegen_1.nil);
      }
    }
    exports.checkDataType = checkDataType;
    function checkDataTypes(dataTypes, data, strictNums, correct) {
      if (dataTypes.length === 1) {
        return checkDataType(dataTypes[0], data, strictNums, correct);
      }
      let cond;
      const types = (0, util_1.toHash)(dataTypes);
      if (types.array && types.object) {
        const notObj = (0, codegen_1._)`typeof ${data} != "object"`;
        cond = types.null ? notObj : (0, codegen_1._)`!${data} || ${notObj}`;
        delete types.null;
        delete types.array;
        delete types.object;
      } else {
        cond = codegen_1.nil;
      }
      if (types.number)
        delete types.integer;
      for (const t in types)
        cond = (0, codegen_1.and)(cond, checkDataType(t, data, strictNums, correct));
      return cond;
    }
    exports.checkDataTypes = checkDataTypes;
    var typeError = {
      message: ({ schema }) => `must be ${schema}`,
      params: ({ schema, schemaValue }) => typeof schema == "string" ? (0, codegen_1._)`{type: ${schema}}` : (0, codegen_1._)`{type: ${schemaValue}}`
    };
    function reportTypeError(it) {
      const cxt = getTypeErrorContext(it);
      (0, errors_1.reportError)(cxt, typeError);
    }
    exports.reportTypeError = reportTypeError;
    function getTypeErrorContext(it) {
      const { gen, data, schema } = it;
      const schemaCode = (0, util_1.schemaRefOrVal)(it, schema, "type");
      return {
        gen,
        keyword: "type",
        data,
        schema: schema.type,
        schemaCode,
        schemaValue: schemaCode,
        parentSchema: schema,
        params: {},
        it
      };
    }
  }
});

// node_modules/ajv/dist/compile/validate/defaults.js
var require_defaults = __commonJS({
  "node_modules/ajv/dist/compile/validate/defaults.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.assignDefaults = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    function assignDefaults(it, ty) {
      const { properties, items } = it.schema;
      if (ty === "object" && properties) {
        for (const key in properties) {
          assignDefault(it, key, properties[key].default);
        }
      } else if (ty === "array" && Array.isArray(items)) {
        items.forEach((sch, i) => assignDefault(it, i, sch.default));
      }
    }
    exports.assignDefaults = assignDefaults;
    function assignDefault(it, prop, defaultValue) {
      const { gen, compositeRule, data, opts } = it;
      if (defaultValue === void 0)
        return;
      const childData = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(prop)}`;
      if (compositeRule) {
        (0, util_1.checkStrictMode)(it, `default is ignored for: ${childData}`);
        return;
      }
      let condition = (0, codegen_1._)`${childData} === undefined`;
      if (opts.useDefaults === "empty") {
        condition = (0, codegen_1._)`${condition} || ${childData} === null || ${childData} === ""`;
      }
      gen.if(condition, (0, codegen_1._)`${childData} = ${(0, codegen_1.stringify)(defaultValue)}`);
    }
  }
});

// node_modules/ajv/dist/vocabularies/code.js
var require_code2 = __commonJS({
  "node_modules/ajv/dist/vocabularies/code.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.validateUnion = exports.validateArray = exports.usePattern = exports.callValidateCode = exports.schemaProperties = exports.allSchemaProperties = exports.noPropertyInData = exports.propertyInData = exports.isOwnProperty = exports.hasPropFunc = exports.reportMissingProp = exports.checkMissingProp = exports.checkReportMissingProp = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var names_1 = require_names();
    var util_2 = require_util();
    function checkReportMissingProp(cxt, prop) {
      const { gen, data, it } = cxt;
      gen.if(noPropertyInData(gen, data, prop, it.opts.ownProperties), () => {
        cxt.setParams({ missingProperty: (0, codegen_1._)`${prop}` }, true);
        cxt.error();
      });
    }
    exports.checkReportMissingProp = checkReportMissingProp;
    function checkMissingProp({ gen, data, it: { opts } }, properties, missing) {
      return (0, codegen_1.or)(...properties.map((prop) => (0, codegen_1.and)(noPropertyInData(gen, data, prop, opts.ownProperties), (0, codegen_1._)`${missing} = ${prop}`)));
    }
    exports.checkMissingProp = checkMissingProp;
    function reportMissingProp(cxt, missing) {
      cxt.setParams({ missingProperty: missing }, true);
      cxt.error();
    }
    exports.reportMissingProp = reportMissingProp;
    function hasPropFunc(gen) {
      return gen.scopeValue("func", {
        // eslint-disable-next-line @typescript-eslint/unbound-method
        ref: Object.prototype.hasOwnProperty,
        code: (0, codegen_1._)`Object.prototype.hasOwnProperty`
      });
    }
    exports.hasPropFunc = hasPropFunc;
    function isOwnProperty(gen, data, property) {
      return (0, codegen_1._)`${hasPropFunc(gen)}.call(${data}, ${property})`;
    }
    exports.isOwnProperty = isOwnProperty;
    function propertyInData(gen, data, property, ownProperties) {
      const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} !== undefined`;
      return ownProperties ? (0, codegen_1._)`${cond} && ${isOwnProperty(gen, data, property)}` : cond;
    }
    exports.propertyInData = propertyInData;
    function noPropertyInData(gen, data, property, ownProperties) {
      const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} === undefined`;
      return ownProperties ? (0, codegen_1.or)(cond, (0, codegen_1.not)(isOwnProperty(gen, data, property))) : cond;
    }
    exports.noPropertyInData = noPropertyInData;
    function allSchemaProperties(schemaMap) {
      return schemaMap ? Object.keys(schemaMap).filter((p) => p !== "__proto__") : [];
    }
    exports.allSchemaProperties = allSchemaProperties;
    function schemaProperties(it, schemaMap) {
      return allSchemaProperties(schemaMap).filter((p) => !(0, util_1.alwaysValidSchema)(it, schemaMap[p]));
    }
    exports.schemaProperties = schemaProperties;
    function callValidateCode({ schemaCode, data, it: { gen, topSchemaRef, schemaPath, errorPath }, it }, func, context, passSchema) {
      const dataAndSchema = passSchema ? (0, codegen_1._)`${schemaCode}, ${data}, ${topSchemaRef}${schemaPath}` : data;
      const valCxt = [
        [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, errorPath)],
        [names_1.default.parentData, it.parentData],
        [names_1.default.parentDataProperty, it.parentDataProperty],
        [names_1.default.rootData, names_1.default.rootData]
      ];
      if (it.opts.dynamicRef)
        valCxt.push([names_1.default.dynamicAnchors, names_1.default.dynamicAnchors]);
      const args = (0, codegen_1._)`${dataAndSchema}, ${gen.object(...valCxt)}`;
      return context !== codegen_1.nil ? (0, codegen_1._)`${func}.call(${context}, ${args})` : (0, codegen_1._)`${func}(${args})`;
    }
    exports.callValidateCode = callValidateCode;
    var newRegExp = (0, codegen_1._)`new RegExp`;
    function usePattern({ gen, it: { opts } }, pattern) {
      const u = opts.unicodeRegExp ? "u" : "";
      const { regExp } = opts.code;
      const rx = regExp(pattern, u);
      return gen.scopeValue("pattern", {
        key: rx.toString(),
        ref: rx,
        code: (0, codegen_1._)`${regExp.code === "new RegExp" ? newRegExp : (0, util_2.useFunc)(gen, regExp)}(${pattern}, ${u})`
      });
    }
    exports.usePattern = usePattern;
    function validateArray2(cxt) {
      const { gen, data, keyword, it } = cxt;
      const valid = gen.name("valid");
      if (it.allErrors) {
        const validArr = gen.let("valid", true);
        validateItems(() => gen.assign(validArr, false));
        return validArr;
      }
      gen.var(valid, true);
      validateItems(() => gen.break());
      return valid;
      function validateItems(notValid) {
        const len = gen.const("len", (0, codegen_1._)`${data}.length`);
        gen.forRange("i", 0, len, (i) => {
          cxt.subschema({
            keyword,
            dataProp: i,
            dataPropType: util_1.Type.Num
          }, valid);
          gen.if((0, codegen_1.not)(valid), notValid);
        });
      }
    }
    exports.validateArray = validateArray2;
    function validateUnion(cxt) {
      const { gen, schema, keyword, it } = cxt;
      if (!Array.isArray(schema))
        throw new Error("ajv implementation error");
      const alwaysValid = schema.some((sch) => (0, util_1.alwaysValidSchema)(it, sch));
      if (alwaysValid && !it.opts.unevaluated)
        return;
      const valid = gen.let("valid", false);
      const schValid = gen.name("_valid");
      gen.block(() => schema.forEach((_sch, i) => {
        const schCxt = cxt.subschema({
          keyword,
          schemaProp: i,
          compositeRule: true
        }, schValid);
        gen.assign(valid, (0, codegen_1._)`${valid} || ${schValid}`);
        const merged = cxt.mergeValidEvaluated(schCxt, schValid);
        if (!merged)
          gen.if((0, codegen_1.not)(valid));
      }));
      cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
    }
    exports.validateUnion = validateUnion;
  }
});

// node_modules/ajv/dist/compile/validate/keyword.js
var require_keyword = __commonJS({
  "node_modules/ajv/dist/compile/validate/keyword.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.validateKeywordUsage = exports.validSchemaType = exports.funcKeywordCode = exports.macroKeywordCode = void 0;
    var codegen_1 = require_codegen();
    var names_1 = require_names();
    var code_1 = require_code2();
    var errors_1 = require_errors();
    function macroKeywordCode(cxt, def) {
      const { gen, keyword, schema, parentSchema, it } = cxt;
      const macroSchema = def.macro.call(it.self, schema, parentSchema, it);
      const schemaRef = useKeyword(gen, keyword, macroSchema);
      if (it.opts.validateSchema !== false)
        it.self.validateSchema(macroSchema, true);
      const valid = gen.name("valid");
      cxt.subschema({
        schema: macroSchema,
        schemaPath: codegen_1.nil,
        errSchemaPath: `${it.errSchemaPath}/${keyword}`,
        topSchemaRef: schemaRef,
        compositeRule: true
      }, valid);
      cxt.pass(valid, () => cxt.error(true));
    }
    exports.macroKeywordCode = macroKeywordCode;
    function funcKeywordCode(cxt, def) {
      var _a3;
      const { gen, keyword, schema, parentSchema, $data, it } = cxt;
      checkAsyncKeyword(it, def);
      const validate = !$data && def.compile ? def.compile.call(it.self, schema, parentSchema, it) : def.validate;
      const validateRef = useKeyword(gen, keyword, validate);
      const valid = gen.let("valid");
      cxt.block$data(valid, validateKeyword);
      cxt.ok((_a3 = def.valid) !== null && _a3 !== void 0 ? _a3 : valid);
      function validateKeyword() {
        if (def.errors === false) {
          assignValid();
          if (def.modifying)
            modifyData(cxt);
          reportErrs(() => cxt.error());
        } else {
          const ruleErrs = def.async ? validateAsync() : validateSync();
          if (def.modifying)
            modifyData(cxt);
          reportErrs(() => addErrs(cxt, ruleErrs));
        }
      }
      function validateAsync() {
        const ruleErrs = gen.let("ruleErrs", null);
        gen.try(() => assignValid((0, codegen_1._)`await `), (e) => gen.assign(valid, false).if((0, codegen_1._)`${e} instanceof ${it.ValidationError}`, () => gen.assign(ruleErrs, (0, codegen_1._)`${e}.errors`), () => gen.throw(e)));
        return ruleErrs;
      }
      function validateSync() {
        const validateErrs = (0, codegen_1._)`${validateRef}.errors`;
        gen.assign(validateErrs, null);
        assignValid(codegen_1.nil);
        return validateErrs;
      }
      function assignValid(_await = def.async ? (0, codegen_1._)`await ` : codegen_1.nil) {
        const passCxt = it.opts.passContext ? names_1.default.this : names_1.default.self;
        const passSchema = !("compile" in def && !$data || def.schema === false);
        gen.assign(valid, (0, codegen_1._)`${_await}${(0, code_1.callValidateCode)(cxt, validateRef, passCxt, passSchema)}`, def.modifying);
      }
      function reportErrs(errors) {
        var _a4;
        gen.if((0, codegen_1.not)((_a4 = def.valid) !== null && _a4 !== void 0 ? _a4 : valid), errors);
      }
    }
    exports.funcKeywordCode = funcKeywordCode;
    function modifyData(cxt) {
      const { gen, data, it } = cxt;
      gen.if(it.parentData, () => gen.assign(data, (0, codegen_1._)`${it.parentData}[${it.parentDataProperty}]`));
    }
    function addErrs(cxt, errs) {
      const { gen } = cxt;
      gen.if((0, codegen_1._)`Array.isArray(${errs})`, () => {
        gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`).assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
        (0, errors_1.extendErrors)(cxt);
      }, () => cxt.error());
    }
    function checkAsyncKeyword({ schemaEnv }, def) {
      if (def.async && !schemaEnv.$async)
        throw new Error("async keyword in sync schema");
    }
    function useKeyword(gen, keyword, result2) {
      if (result2 === void 0)
        throw new Error(`keyword "${keyword}" failed to compile`);
      return gen.scopeValue("keyword", typeof result2 == "function" ? { ref: result2 } : { ref: result2, code: (0, codegen_1.stringify)(result2) });
    }
    function validSchemaType(schema, schemaType, allowUndefined = false) {
      return !schemaType.length || schemaType.some((st) => st === "array" ? Array.isArray(schema) : st === "object" ? schema && typeof schema == "object" && !Array.isArray(schema) : typeof schema == st || allowUndefined && typeof schema == "undefined");
    }
    exports.validSchemaType = validSchemaType;
    function validateKeywordUsage({ schema, opts, self, errSchemaPath }, def, keyword) {
      if (Array.isArray(def.keyword) ? !def.keyword.includes(keyword) : def.keyword !== keyword) {
        throw new Error("ajv implementation error");
      }
      const deps = def.dependencies;
      if (deps === null || deps === void 0 ? void 0 : deps.some((kwd) => !Object.prototype.hasOwnProperty.call(schema, kwd))) {
        throw new Error(`parent schema must have dependencies of ${keyword}: ${deps.join(",")}`);
      }
      if (def.validateSchema) {
        const valid = def.validateSchema(schema[keyword]);
        if (!valid) {
          const msg = `keyword "${keyword}" value is invalid at path "${errSchemaPath}": ` + self.errorsText(def.validateSchema.errors);
          if (opts.validateSchema === "log")
            self.logger.error(msg);
          else
            throw new Error(msg);
        }
      }
    }
    exports.validateKeywordUsage = validateKeywordUsage;
  }
});

// node_modules/ajv/dist/compile/validate/subschema.js
var require_subschema = __commonJS({
  "node_modules/ajv/dist/compile/validate/subschema.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.extendSubschemaMode = exports.extendSubschemaData = exports.getSubschema = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    function getSubschema(it, { keyword, schemaProp, schema, schemaPath, errSchemaPath, topSchemaRef }) {
      if (keyword !== void 0 && schema !== void 0) {
        throw new Error('both "keyword" and "schema" passed, only one allowed');
      }
      if (keyword !== void 0) {
        const sch = it.schema[keyword];
        return schemaProp === void 0 ? {
          schema: sch,
          schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}`,
          errSchemaPath: `${it.errSchemaPath}/${keyword}`
        } : {
          schema: sch[schemaProp],
          schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}${(0, codegen_1.getProperty)(schemaProp)}`,
          errSchemaPath: `${it.errSchemaPath}/${keyword}/${(0, util_1.escapeFragment)(schemaProp)}`
        };
      }
      if (schema !== void 0) {
        if (schemaPath === void 0 || errSchemaPath === void 0 || topSchemaRef === void 0) {
          throw new Error('"schemaPath", "errSchemaPath" and "topSchemaRef" are required with "schema"');
        }
        return {
          schema,
          schemaPath,
          topSchemaRef,
          errSchemaPath
        };
      }
      throw new Error('either "keyword" or "schema" must be passed');
    }
    exports.getSubschema = getSubschema;
    function extendSubschemaData(subschema, it, { dataProp, dataPropType: dpType, data, dataTypes, propertyName }) {
      if (data !== void 0 && dataProp !== void 0) {
        throw new Error('both "data" and "dataProp" passed, only one allowed');
      }
      const { gen } = it;
      if (dataProp !== void 0) {
        const { errorPath, dataPathArr, opts } = it;
        const nextData = gen.let("data", (0, codegen_1._)`${it.data}${(0, codegen_1.getProperty)(dataProp)}`, true);
        dataContextProps(nextData);
        subschema.errorPath = (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(dataProp, dpType, opts.jsPropertySyntax)}`;
        subschema.parentDataProperty = (0, codegen_1._)`${dataProp}`;
        subschema.dataPathArr = [...dataPathArr, subschema.parentDataProperty];
      }
      if (data !== void 0) {
        const nextData = data instanceof codegen_1.Name ? data : gen.let("data", data, true);
        dataContextProps(nextData);
        if (propertyName !== void 0)
          subschema.propertyName = propertyName;
      }
      if (dataTypes)
        subschema.dataTypes = dataTypes;
      function dataContextProps(_nextData) {
        subschema.data = _nextData;
        subschema.dataLevel = it.dataLevel + 1;
        subschema.dataTypes = [];
        it.definedProperties = /* @__PURE__ */ new Set();
        subschema.parentData = it.data;
        subschema.dataNames = [...it.dataNames, _nextData];
      }
    }
    exports.extendSubschemaData = extendSubschemaData;
    function extendSubschemaMode(subschema, { jtdDiscriminator, jtdMetadata, compositeRule, createErrors, allErrors }) {
      if (compositeRule !== void 0)
        subschema.compositeRule = compositeRule;
      if (createErrors !== void 0)
        subschema.createErrors = createErrors;
      if (allErrors !== void 0)
        subschema.allErrors = allErrors;
      subschema.jtdDiscriminator = jtdDiscriminator;
      subschema.jtdMetadata = jtdMetadata;
    }
    exports.extendSubschemaMode = extendSubschemaMode;
  }
});

// node_modules/fast-deep-equal/index.js
var require_fast_deep_equal = __commonJS({
  "node_modules/fast-deep-equal/index.js"(exports, module) {
    "use strict";
    module.exports = function equal(a, b) {
      if (a === b) return true;
      if (a && b && typeof a == "object" && typeof b == "object") {
        if (a.constructor !== b.constructor) return false;
        var length, i, keys;
        if (Array.isArray(a)) {
          length = a.length;
          if (length != b.length) return false;
          for (i = length; i-- !== 0; )
            if (!equal(a[i], b[i])) return false;
          return true;
        }
        if (a.constructor === RegExp) return a.source === b.source && a.flags === b.flags;
        if (a.valueOf !== Object.prototype.valueOf) return a.valueOf() === b.valueOf();
        if (a.toString !== Object.prototype.toString) return a.toString() === b.toString();
        keys = Object.keys(a);
        length = keys.length;
        if (length !== Object.keys(b).length) return false;
        for (i = length; i-- !== 0; )
          if (!Object.prototype.hasOwnProperty.call(b, keys[i])) return false;
        for (i = length; i-- !== 0; ) {
          var key = keys[i];
          if (!equal(a[key], b[key])) return false;
        }
        return true;
      }
      return a !== a && b !== b;
    };
  }
});

// node_modules/json-schema-traverse/index.js
var require_json_schema_traverse = __commonJS({
  "node_modules/json-schema-traverse/index.js"(exports, module) {
    "use strict";
    var traverse = module.exports = function(schema, opts, cb) {
      if (typeof opts == "function") {
        cb = opts;
        opts = {};
      }
      cb = opts.cb || cb;
      var pre = typeof cb == "function" ? cb : cb.pre || function() {
      };
      var post = cb.post || function() {
      };
      _traverse(opts, pre, post, schema, "", schema);
    };
    traverse.keywords = {
      additionalItems: true,
      items: true,
      contains: true,
      additionalProperties: true,
      propertyNames: true,
      not: true,
      if: true,
      then: true,
      else: true
    };
    traverse.arrayKeywords = {
      items: true,
      allOf: true,
      anyOf: true,
      oneOf: true
    };
    traverse.propsKeywords = {
      $defs: true,
      definitions: true,
      properties: true,
      patternProperties: true,
      dependencies: true
    };
    traverse.skipKeywords = {
      default: true,
      enum: true,
      const: true,
      required: true,
      maximum: true,
      minimum: true,
      exclusiveMaximum: true,
      exclusiveMinimum: true,
      multipleOf: true,
      maxLength: true,
      minLength: true,
      pattern: true,
      format: true,
      maxItems: true,
      minItems: true,
      uniqueItems: true,
      maxProperties: true,
      minProperties: true
    };
    function _traverse(opts, pre, post, schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex) {
      if (schema && typeof schema == "object" && !Array.isArray(schema)) {
        pre(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
        for (var key in schema) {
          var sch = schema[key];
          if (Array.isArray(sch)) {
            if (key in traverse.arrayKeywords) {
              for (var i = 0; i < sch.length; i++)
                _traverse(opts, pre, post, sch[i], jsonPtr + "/" + key + "/" + i, rootSchema, jsonPtr, key, schema, i);
            }
          } else if (key in traverse.propsKeywords) {
            if (sch && typeof sch == "object") {
              for (var prop in sch)
                _traverse(opts, pre, post, sch[prop], jsonPtr + "/" + key + "/" + escapeJsonPtr(prop), rootSchema, jsonPtr, key, schema, prop);
            }
          } else if (key in traverse.keywords || opts.allKeys && !(key in traverse.skipKeywords)) {
            _traverse(opts, pre, post, sch, jsonPtr + "/" + key, rootSchema, jsonPtr, key, schema);
          }
        }
        post(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
      }
    }
    function escapeJsonPtr(str) {
      return str.replace(/~/g, "~0").replace(/\//g, "~1");
    }
  }
});

// node_modules/ajv/dist/compile/resolve.js
var require_resolve = __commonJS({
  "node_modules/ajv/dist/compile/resolve.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.getSchemaRefs = exports.resolveUrl = exports.normalizeId = exports._getFullPath = exports.getFullPath = exports.inlineRef = void 0;
    var util_1 = require_util();
    var equal = require_fast_deep_equal();
    var traverse = require_json_schema_traverse();
    var SIMPLE_INLINED = /* @__PURE__ */ new Set([
      "type",
      "format",
      "pattern",
      "maxLength",
      "minLength",
      "maxProperties",
      "minProperties",
      "maxItems",
      "minItems",
      "maximum",
      "minimum",
      "uniqueItems",
      "multipleOf",
      "required",
      "enum",
      "const"
    ]);
    function inlineRef(schema, limit = true) {
      if (typeof schema == "boolean")
        return true;
      if (limit === true)
        return !hasRef(schema);
      if (!limit)
        return false;
      return countKeys(schema) <= limit;
    }
    exports.inlineRef = inlineRef;
    var REF_KEYWORDS = /* @__PURE__ */ new Set([
      "$ref",
      "$recursiveRef",
      "$recursiveAnchor",
      "$dynamicRef",
      "$dynamicAnchor"
    ]);
    function hasRef(schema) {
      for (const key in schema) {
        if (REF_KEYWORDS.has(key))
          return true;
        const sch = schema[key];
        if (Array.isArray(sch) && sch.some(hasRef))
          return true;
        if (typeof sch == "object" && hasRef(sch))
          return true;
      }
      return false;
    }
    function countKeys(schema) {
      let count = 0;
      for (const key in schema) {
        if (key === "$ref")
          return Infinity;
        count++;
        if (SIMPLE_INLINED.has(key))
          continue;
        if (typeof schema[key] == "object") {
          (0, util_1.eachItem)(schema[key], (sch) => count += countKeys(sch));
        }
        if (count === Infinity)
          return Infinity;
      }
      return count;
    }
    function getFullPath(resolver, id = "", normalize) {
      if (normalize !== false)
        id = normalizeId(id);
      const p = resolver.parse(id);
      return _getFullPath(resolver, p);
    }
    exports.getFullPath = getFullPath;
    function _getFullPath(resolver, p) {
      const serialized = resolver.serialize(p);
      return serialized.split("#")[0] + "#";
    }
    exports._getFullPath = _getFullPath;
    var TRAILING_SLASH_HASH = /#\/?$/;
    function normalizeId(id) {
      return id ? id.replace(TRAILING_SLASH_HASH, "") : "";
    }
    exports.normalizeId = normalizeId;
    function resolveUrl(resolver, baseId, id) {
      id = normalizeId(id);
      return resolver.resolve(baseId, id);
    }
    exports.resolveUrl = resolveUrl;
    var ANCHOR = /^[a-z_][-a-z0-9._]*$/i;
    function getSchemaRefs(schema, baseId) {
      if (typeof schema == "boolean")
        return {};
      const { schemaId, uriResolver } = this.opts;
      const schId = normalizeId(schema[schemaId] || baseId);
      const baseIds = { "": schId };
      const pathPrefix = getFullPath(uriResolver, schId, false);
      const localRefs = {};
      const schemaRefs = /* @__PURE__ */ new Set();
      traverse(schema, { allKeys: true }, (sch, jsonPtr, _, parentJsonPtr) => {
        if (parentJsonPtr === void 0)
          return;
        const fullPath = pathPrefix + jsonPtr;
        let innerBaseId = baseIds[parentJsonPtr];
        if (typeof sch[schemaId] == "string")
          innerBaseId = addRef.call(this, sch[schemaId]);
        addAnchor.call(this, sch.$anchor);
        addAnchor.call(this, sch.$dynamicAnchor);
        baseIds[jsonPtr] = innerBaseId;
        function addRef(ref) {
          const _resolve = this.opts.uriResolver.resolve;
          ref = normalizeId(innerBaseId ? _resolve(innerBaseId, ref) : ref);
          if (schemaRefs.has(ref))
            throw ambiguos(ref);
          schemaRefs.add(ref);
          let schOrRef = this.refs[ref];
          if (typeof schOrRef == "string")
            schOrRef = this.refs[schOrRef];
          if (typeof schOrRef == "object") {
            checkAmbiguosRef(sch, schOrRef.schema, ref);
          } else if (ref !== normalizeId(fullPath)) {
            if (ref[0] === "#") {
              checkAmbiguosRef(sch, localRefs[ref], ref);
              localRefs[ref] = sch;
            } else {
              this.refs[ref] = fullPath;
            }
          }
          return ref;
        }
        function addAnchor(anchor) {
          if (typeof anchor == "string") {
            if (!ANCHOR.test(anchor))
              throw new Error(`invalid anchor "${anchor}"`);
            addRef.call(this, `#${anchor}`);
          }
        }
      });
      return localRefs;
      function checkAmbiguosRef(sch1, sch2, ref) {
        if (sch2 !== void 0 && !equal(sch1, sch2))
          throw ambiguos(ref);
      }
      function ambiguos(ref) {
        return new Error(`reference "${ref}" resolves to more than one schema`);
      }
    }
    exports.getSchemaRefs = getSchemaRefs;
  }
});

// node_modules/ajv/dist/compile/validate/index.js
var require_validate = __commonJS({
  "node_modules/ajv/dist/compile/validate/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.getData = exports.KeywordCxt = exports.validateFunctionCode = void 0;
    var boolSchema_1 = require_boolSchema();
    var dataType_1 = require_dataType();
    var applicability_1 = require_applicability();
    var dataType_2 = require_dataType();
    var defaults_1 = require_defaults();
    var keyword_1 = require_keyword();
    var subschema_1 = require_subschema();
    var codegen_1 = require_codegen();
    var names_1 = require_names();
    var resolve_1 = require_resolve();
    var util_1 = require_util();
    var errors_1 = require_errors();
    function validateFunctionCode(it) {
      if (isSchemaObj(it)) {
        checkKeywords(it);
        if (schemaCxtHasRules(it)) {
          topSchemaObjCode(it);
          return;
        }
      }
      validateFunction(it, () => (0, boolSchema_1.topBoolOrEmptySchema)(it));
    }
    exports.validateFunctionCode = validateFunctionCode;
    function validateFunction({ gen, validateName, schema, schemaEnv, opts }, body) {
      if (opts.code.es5) {
        gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${names_1.default.valCxt}`, schemaEnv.$async, () => {
          gen.code((0, codegen_1._)`"use strict"; ${funcSourceUrl(schema, opts)}`);
          destructureValCxtES5(gen, opts);
          gen.code(body);
        });
      } else {
        gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${destructureValCxt(opts)}`, schemaEnv.$async, () => gen.code(funcSourceUrl(schema, opts)).code(body));
      }
    }
    function destructureValCxt(opts) {
      return (0, codegen_1._)`{${names_1.default.instancePath}="", ${names_1.default.parentData}, ${names_1.default.parentDataProperty}, ${names_1.default.rootData}=${names_1.default.data}${opts.dynamicRef ? (0, codegen_1._)`, ${names_1.default.dynamicAnchors}={}` : codegen_1.nil}}={}`;
    }
    function destructureValCxtES5(gen, opts) {
      gen.if(names_1.default.valCxt, () => {
        gen.var(names_1.default.instancePath, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.instancePath}`);
        gen.var(names_1.default.parentData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentData}`);
        gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentDataProperty}`);
        gen.var(names_1.default.rootData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.rootData}`);
        if (opts.dynamicRef)
          gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.dynamicAnchors}`);
      }, () => {
        gen.var(names_1.default.instancePath, (0, codegen_1._)`""`);
        gen.var(names_1.default.parentData, (0, codegen_1._)`undefined`);
        gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`undefined`);
        gen.var(names_1.default.rootData, names_1.default.data);
        if (opts.dynamicRef)
          gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`{}`);
      });
    }
    function topSchemaObjCode(it) {
      const { schema, opts, gen } = it;
      validateFunction(it, () => {
        if (opts.$comment && schema.$comment)
          commentKeyword(it);
        checkNoDefault(it);
        gen.let(names_1.default.vErrors, null);
        gen.let(names_1.default.errors, 0);
        if (opts.unevaluated)
          resetEvaluated(it);
        typeAndKeywords(it);
        returnResults(it);
      });
      return;
    }
    function resetEvaluated(it) {
      const { gen, validateName } = it;
      it.evaluated = gen.const("evaluated", (0, codegen_1._)`${validateName}.evaluated`);
      gen.if((0, codegen_1._)`${it.evaluated}.dynamicProps`, () => gen.assign((0, codegen_1._)`${it.evaluated}.props`, (0, codegen_1._)`undefined`));
      gen.if((0, codegen_1._)`${it.evaluated}.dynamicItems`, () => gen.assign((0, codegen_1._)`${it.evaluated}.items`, (0, codegen_1._)`undefined`));
    }
    function funcSourceUrl(schema, opts) {
      const schId = typeof schema == "object" && schema[opts.schemaId];
      return schId && (opts.code.source || opts.code.process) ? (0, codegen_1._)`/*# sourceURL=${schId} */` : codegen_1.nil;
    }
    function subschemaCode(it, valid) {
      if (isSchemaObj(it)) {
        checkKeywords(it);
        if (schemaCxtHasRules(it)) {
          subSchemaObjCode(it, valid);
          return;
        }
      }
      (0, boolSchema_1.boolOrEmptySchema)(it, valid);
    }
    function schemaCxtHasRules({ schema, self }) {
      if (typeof schema == "boolean")
        return !schema;
      for (const key in schema)
        if (self.RULES.all[key])
          return true;
      return false;
    }
    function isSchemaObj(it) {
      return typeof it.schema != "boolean";
    }
    function subSchemaObjCode(it, valid) {
      const { schema, gen, opts } = it;
      if (opts.$comment && schema.$comment)
        commentKeyword(it);
      updateContext(it);
      checkAsyncSchema(it);
      const errsCount = gen.const("_errs", names_1.default.errors);
      typeAndKeywords(it, errsCount);
      gen.var(valid, (0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
    }
    function checkKeywords(it) {
      (0, util_1.checkUnknownRules)(it);
      checkRefsAndKeywords(it);
    }
    function typeAndKeywords(it, errsCount) {
      if (it.opts.jtd)
        return schemaKeywords(it, [], false, errsCount);
      const types = (0, dataType_1.getSchemaTypes)(it.schema);
      const checkedTypes = (0, dataType_1.coerceAndCheckDataType)(it, types);
      schemaKeywords(it, types, !checkedTypes, errsCount);
    }
    function checkRefsAndKeywords(it) {
      const { schema, errSchemaPath, opts, self } = it;
      if (schema.$ref && opts.ignoreKeywordsWithRef && (0, util_1.schemaHasRulesButRef)(schema, self.RULES)) {
        self.logger.warn(`$ref: keywords ignored in schema at path "${errSchemaPath}"`);
      }
    }
    function checkNoDefault(it) {
      const { schema, opts } = it;
      if (schema.default !== void 0 && opts.useDefaults && opts.strictSchema) {
        (0, util_1.checkStrictMode)(it, "default is ignored in the schema root");
      }
    }
    function updateContext(it) {
      const schId = it.schema[it.opts.schemaId];
      if (schId)
        it.baseId = (0, resolve_1.resolveUrl)(it.opts.uriResolver, it.baseId, schId);
    }
    function checkAsyncSchema(it) {
      if (it.schema.$async && !it.schemaEnv.$async)
        throw new Error("async schema in sync schema");
    }
    function commentKeyword({ gen, schemaEnv, schema, errSchemaPath, opts }) {
      const msg = schema.$comment;
      if (opts.$comment === true) {
        gen.code((0, codegen_1._)`${names_1.default.self}.logger.log(${msg})`);
      } else if (typeof opts.$comment == "function") {
        const schemaPath = (0, codegen_1.str)`${errSchemaPath}/$comment`;
        const rootName = gen.scopeValue("root", { ref: schemaEnv.root });
        gen.code((0, codegen_1._)`${names_1.default.self}.opts.$comment(${msg}, ${schemaPath}, ${rootName}.schema)`);
      }
    }
    function returnResults(it) {
      const { gen, schemaEnv, validateName, ValidationError, opts } = it;
      if (schemaEnv.$async) {
        gen.if((0, codegen_1._)`${names_1.default.errors} === 0`, () => gen.return(names_1.default.data), () => gen.throw((0, codegen_1._)`new ${ValidationError}(${names_1.default.vErrors})`));
      } else {
        gen.assign((0, codegen_1._)`${validateName}.errors`, names_1.default.vErrors);
        if (opts.unevaluated)
          assignEvaluated(it);
        gen.return((0, codegen_1._)`${names_1.default.errors} === 0`);
      }
    }
    function assignEvaluated({ gen, evaluated, props, items }) {
      if (props instanceof codegen_1.Name)
        gen.assign((0, codegen_1._)`${evaluated}.props`, props);
      if (items instanceof codegen_1.Name)
        gen.assign((0, codegen_1._)`${evaluated}.items`, items);
    }
    function schemaKeywords(it, types, typeErrors, errsCount) {
      const { gen, schema, data, allErrors, opts, self } = it;
      const { RULES } = self;
      if (schema.$ref && (opts.ignoreKeywordsWithRef || !(0, util_1.schemaHasRulesButRef)(schema, RULES))) {
        gen.block(() => keywordCode(it, "$ref", RULES.all.$ref.definition));
        return;
      }
      if (!opts.jtd)
        checkStrictTypes(it, types);
      gen.block(() => {
        for (const group of RULES.rules)
          groupKeywords(group);
        groupKeywords(RULES.post);
      });
      function groupKeywords(group) {
        if (!(0, applicability_1.shouldUseGroup)(schema, group))
          return;
        if (group.type) {
          gen.if((0, dataType_2.checkDataType)(group.type, data, opts.strictNumbers));
          iterateKeywords(it, group);
          if (types.length === 1 && types[0] === group.type && typeErrors) {
            gen.else();
            (0, dataType_2.reportTypeError)(it);
          }
          gen.endIf();
        } else {
          iterateKeywords(it, group);
        }
        if (!allErrors)
          gen.if((0, codegen_1._)`${names_1.default.errors} === ${errsCount || 0}`);
      }
    }
    function iterateKeywords(it, group) {
      const { gen, schema, opts: { useDefaults } } = it;
      if (useDefaults)
        (0, defaults_1.assignDefaults)(it, group.type);
      gen.block(() => {
        for (const rule of group.rules) {
          if ((0, applicability_1.shouldUseRule)(schema, rule)) {
            keywordCode(it, rule.keyword, rule.definition, group.type);
          }
        }
      });
    }
    function checkStrictTypes(it, types) {
      if (it.schemaEnv.meta || !it.opts.strictTypes)
        return;
      checkContextTypes(it, types);
      if (!it.opts.allowUnionTypes)
        checkMultipleTypes(it, types);
      checkKeywordTypes(it, it.dataTypes);
    }
    function checkContextTypes(it, types) {
      if (!types.length)
        return;
      if (!it.dataTypes.length) {
        it.dataTypes = types;
        return;
      }
      types.forEach((t) => {
        if (!includesType(it.dataTypes, t)) {
          strictTypesError(it, `type "${t}" not allowed by context "${it.dataTypes.join(",")}"`);
        }
      });
      narrowSchemaTypes(it, types);
    }
    function checkMultipleTypes(it, ts) {
      if (ts.length > 1 && !(ts.length === 2 && ts.includes("null"))) {
        strictTypesError(it, "use allowUnionTypes to allow union type keyword");
      }
    }
    function checkKeywordTypes(it, ts) {
      const rules = it.self.RULES.all;
      for (const keyword in rules) {
        const rule = rules[keyword];
        if (typeof rule == "object" && (0, applicability_1.shouldUseRule)(it.schema, rule)) {
          const { type } = rule.definition;
          if (type.length && !type.some((t) => hasApplicableType(ts, t))) {
            strictTypesError(it, `missing type "${type.join(",")}" for keyword "${keyword}"`);
          }
        }
      }
    }
    function hasApplicableType(schTs, kwdT) {
      return schTs.includes(kwdT) || kwdT === "number" && schTs.includes("integer");
    }
    function includesType(ts, t) {
      return ts.includes(t) || t === "integer" && ts.includes("number");
    }
    function narrowSchemaTypes(it, withTypes) {
      const ts = [];
      for (const t of it.dataTypes) {
        if (includesType(withTypes, t))
          ts.push(t);
        else if (withTypes.includes("integer") && t === "number")
          ts.push("integer");
      }
      it.dataTypes = ts;
    }
    function strictTypesError(it, msg) {
      const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
      msg += ` at "${schemaPath}" (strictTypes)`;
      (0, util_1.checkStrictMode)(it, msg, it.opts.strictTypes);
    }
    var KeywordCxt = class {
      constructor(it, def, keyword) {
        (0, keyword_1.validateKeywordUsage)(it, def, keyword);
        this.gen = it.gen;
        this.allErrors = it.allErrors;
        this.keyword = keyword;
        this.data = it.data;
        this.schema = it.schema[keyword];
        this.$data = def.$data && it.opts.$data && this.schema && this.schema.$data;
        this.schemaValue = (0, util_1.schemaRefOrVal)(it, this.schema, keyword, this.$data);
        this.schemaType = def.schemaType;
        this.parentSchema = it.schema;
        this.params = {};
        this.it = it;
        this.def = def;
        if (this.$data) {
          this.schemaCode = it.gen.const("vSchema", getData(this.$data, it));
        } else {
          this.schemaCode = this.schemaValue;
          if (!(0, keyword_1.validSchemaType)(this.schema, def.schemaType, def.allowUndefined)) {
            throw new Error(`${keyword} value must be ${JSON.stringify(def.schemaType)}`);
          }
        }
        if ("code" in def ? def.trackErrors : def.errors !== false) {
          this.errsCount = it.gen.const("_errs", names_1.default.errors);
        }
      }
      result(condition, successAction, failAction) {
        this.failResult((0, codegen_1.not)(condition), successAction, failAction);
      }
      failResult(condition, successAction, failAction) {
        this.gen.if(condition);
        if (failAction)
          failAction();
        else
          this.error();
        if (successAction) {
          this.gen.else();
          successAction();
          if (this.allErrors)
            this.gen.endIf();
        } else {
          if (this.allErrors)
            this.gen.endIf();
          else
            this.gen.else();
        }
      }
      pass(condition, failAction) {
        this.failResult((0, codegen_1.not)(condition), void 0, failAction);
      }
      fail(condition) {
        if (condition === void 0) {
          this.error();
          if (!this.allErrors)
            this.gen.if(false);
          return;
        }
        this.gen.if(condition);
        this.error();
        if (this.allErrors)
          this.gen.endIf();
        else
          this.gen.else();
      }
      fail$data(condition) {
        if (!this.$data)
          return this.fail(condition);
        const { schemaCode } = this;
        this.fail((0, codegen_1._)`${schemaCode} !== undefined && (${(0, codegen_1.or)(this.invalid$data(), condition)})`);
      }
      error(append, errorParams, errorPaths) {
        if (errorParams) {
          this.setParams(errorParams);
          this._error(append, errorPaths);
          this.setParams({});
          return;
        }
        this._error(append, errorPaths);
      }
      _error(append, errorPaths) {
        ;
        (append ? errors_1.reportExtraError : errors_1.reportError)(this, this.def.error, errorPaths);
      }
      $dataError() {
        (0, errors_1.reportError)(this, this.def.$dataError || errors_1.keyword$DataError);
      }
      reset() {
        if (this.errsCount === void 0)
          throw new Error('add "trackErrors" to keyword definition');
        (0, errors_1.resetErrorsCount)(this.gen, this.errsCount);
      }
      ok(cond) {
        if (!this.allErrors)
          this.gen.if(cond);
      }
      setParams(obj, assign) {
        if (assign)
          Object.assign(this.params, obj);
        else
          this.params = obj;
      }
      block$data(valid, codeBlock, $dataValid = codegen_1.nil) {
        this.gen.block(() => {
          this.check$data(valid, $dataValid);
          codeBlock();
        });
      }
      check$data(valid = codegen_1.nil, $dataValid = codegen_1.nil) {
        if (!this.$data)
          return;
        const { gen, schemaCode, schemaType, def } = this;
        gen.if((0, codegen_1.or)((0, codegen_1._)`${schemaCode} === undefined`, $dataValid));
        if (valid !== codegen_1.nil)
          gen.assign(valid, true);
        if (schemaType.length || def.validateSchema) {
          gen.elseIf(this.invalid$data());
          this.$dataError();
          if (valid !== codegen_1.nil)
            gen.assign(valid, false);
        }
        gen.else();
      }
      invalid$data() {
        const { gen, schemaCode, schemaType, def, it } = this;
        return (0, codegen_1.or)(wrong$DataType(), invalid$DataSchema());
        function wrong$DataType() {
          if (schemaType.length) {
            if (!(schemaCode instanceof codegen_1.Name))
              throw new Error("ajv implementation error");
            const st = Array.isArray(schemaType) ? schemaType : [schemaType];
            return (0, codegen_1._)`${(0, dataType_2.checkDataTypes)(st, schemaCode, it.opts.strictNumbers, dataType_2.DataType.Wrong)}`;
          }
          return codegen_1.nil;
        }
        function invalid$DataSchema() {
          if (def.validateSchema) {
            const validateSchemaRef = gen.scopeValue("validate$data", { ref: def.validateSchema });
            return (0, codegen_1._)`!${validateSchemaRef}(${schemaCode})`;
          }
          return codegen_1.nil;
        }
      }
      subschema(appl, valid) {
        const subschema = (0, subschema_1.getSubschema)(this.it, appl);
        (0, subschema_1.extendSubschemaData)(subschema, this.it, appl);
        (0, subschema_1.extendSubschemaMode)(subschema, appl);
        const nextContext = { ...this.it, ...subschema, items: void 0, props: void 0 };
        subschemaCode(nextContext, valid);
        return nextContext;
      }
      mergeEvaluated(schemaCxt, toName) {
        const { it, gen } = this;
        if (!it.opts.unevaluated)
          return;
        if (it.props !== true && schemaCxt.props !== void 0) {
          it.props = util_1.mergeEvaluated.props(gen, schemaCxt.props, it.props, toName);
        }
        if (it.items !== true && schemaCxt.items !== void 0) {
          it.items = util_1.mergeEvaluated.items(gen, schemaCxt.items, it.items, toName);
        }
      }
      mergeValidEvaluated(schemaCxt, valid) {
        const { it, gen } = this;
        if (it.opts.unevaluated && (it.props !== true || it.items !== true)) {
          gen.if(valid, () => this.mergeEvaluated(schemaCxt, codegen_1.Name));
          return true;
        }
      }
    };
    exports.KeywordCxt = KeywordCxt;
    function keywordCode(it, keyword, def, ruleType) {
      const cxt = new KeywordCxt(it, def, keyword);
      if ("code" in def) {
        def.code(cxt, ruleType);
      } else if (cxt.$data && def.validate) {
        (0, keyword_1.funcKeywordCode)(cxt, def);
      } else if ("macro" in def) {
        (0, keyword_1.macroKeywordCode)(cxt, def);
      } else if (def.compile || def.validate) {
        (0, keyword_1.funcKeywordCode)(cxt, def);
      }
    }
    var JSON_POINTER = /^\/(?:[^~]|~0|~1)*$/;
    var RELATIVE_JSON_POINTER = /^([0-9]+)(#|\/(?:[^~]|~0|~1)*)?$/;
    function getData($data, { dataLevel, dataNames, dataPathArr }) {
      let jsonPointer;
      let data;
      if ($data === "")
        return names_1.default.rootData;
      if ($data[0] === "/") {
        if (!JSON_POINTER.test($data))
          throw new Error(`Invalid JSON-pointer: ${$data}`);
        jsonPointer = $data;
        data = names_1.default.rootData;
      } else {
        const matches = RELATIVE_JSON_POINTER.exec($data);
        if (!matches)
          throw new Error(`Invalid JSON-pointer: ${$data}`);
        const up = +matches[1];
        jsonPointer = matches[2];
        if (jsonPointer === "#") {
          if (up >= dataLevel)
            throw new Error(errorMsg("property/index", up));
          return dataPathArr[dataLevel - up];
        }
        if (up > dataLevel)
          throw new Error(errorMsg("data", up));
        data = dataNames[dataLevel - up];
        if (!jsonPointer)
          return data;
      }
      let expr = data;
      const segments = jsonPointer.split("/");
      for (const segment of segments) {
        if (segment) {
          data = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)((0, util_1.unescapeJsonPointer)(segment))}`;
          expr = (0, codegen_1._)`${expr} && ${data}`;
        }
      }
      return expr;
      function errorMsg(pointerType, up) {
        return `Cannot access ${pointerType} ${up} levels up, current level is ${dataLevel}`;
      }
    }
    exports.getData = getData;
  }
});

// node_modules/ajv/dist/runtime/validation_error.js
var require_validation_error = __commonJS({
  "node_modules/ajv/dist/runtime/validation_error.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var ValidationError = class extends Error {
      constructor(errors) {
        super("validation failed");
        this.errors = errors;
        this.ajv = this.validation = true;
      }
    };
    exports.default = ValidationError;
  }
});

// node_modules/ajv/dist/compile/ref_error.js
var require_ref_error = __commonJS({
  "node_modules/ajv/dist/compile/ref_error.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var resolve_1 = require_resolve();
    var MissingRefError = class extends Error {
      constructor(resolver, baseId, ref, msg) {
        super(msg || `can't resolve reference ${ref} from id ${baseId}`);
        this.missingRef = (0, resolve_1.resolveUrl)(resolver, baseId, ref);
        this.missingSchema = (0, resolve_1.normalizeId)((0, resolve_1.getFullPath)(resolver, this.missingRef));
      }
    };
    exports.default = MissingRefError;
  }
});

// node_modules/ajv/dist/compile/index.js
var require_compile = __commonJS({
  "node_modules/ajv/dist/compile/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.resolveSchema = exports.getCompilingSchema = exports.resolveRef = exports.compileSchema = exports.SchemaEnv = void 0;
    var codegen_1 = require_codegen();
    var validation_error_1 = require_validation_error();
    var names_1 = require_names();
    var resolve_1 = require_resolve();
    var util_1 = require_util();
    var validate_1 = require_validate();
    var SchemaEnv = class {
      constructor(env) {
        var _a3;
        this.refs = {};
        this.dynamicAnchors = {};
        let schema;
        if (typeof env.schema == "object")
          schema = env.schema;
        this.schema = env.schema;
        this.schemaId = env.schemaId;
        this.root = env.root || this;
        this.baseId = (_a3 = env.baseId) !== null && _a3 !== void 0 ? _a3 : (0, resolve_1.normalizeId)(schema === null || schema === void 0 ? void 0 : schema[env.schemaId || "$id"]);
        this.schemaPath = env.schemaPath;
        this.localRefs = env.localRefs;
        this.meta = env.meta;
        this.$async = schema === null || schema === void 0 ? void 0 : schema.$async;
        this.refs = {};
      }
    };
    exports.SchemaEnv = SchemaEnv;
    function compileSchema(sch) {
      const _sch = getCompilingSchema.call(this, sch);
      if (_sch)
        return _sch;
      const rootId = (0, resolve_1.getFullPath)(this.opts.uriResolver, sch.root.baseId);
      const { es5, lines } = this.opts.code;
      const { ownProperties } = this.opts;
      const gen = new codegen_1.CodeGen(this.scope, { es5, lines, ownProperties });
      let _ValidationError;
      if (sch.$async) {
        _ValidationError = gen.scopeValue("Error", {
          ref: validation_error_1.default,
          code: (0, codegen_1._)`require("ajv/dist/runtime/validation_error").default`
        });
      }
      const validateName = gen.scopeName("validate");
      sch.validateName = validateName;
      const schemaCxt = {
        gen,
        allErrors: this.opts.allErrors,
        data: names_1.default.data,
        parentData: names_1.default.parentData,
        parentDataProperty: names_1.default.parentDataProperty,
        dataNames: [names_1.default.data],
        dataPathArr: [codegen_1.nil],
        // TODO can its length be used as dataLevel if nil is removed?
        dataLevel: 0,
        dataTypes: [],
        definedProperties: /* @__PURE__ */ new Set(),
        topSchemaRef: gen.scopeValue("schema", this.opts.code.source === true ? { ref: sch.schema, code: (0, codegen_1.stringify)(sch.schema) } : { ref: sch.schema }),
        validateName,
        ValidationError: _ValidationError,
        schema: sch.schema,
        schemaEnv: sch,
        rootId,
        baseId: sch.baseId || rootId,
        schemaPath: codegen_1.nil,
        errSchemaPath: sch.schemaPath || (this.opts.jtd ? "" : "#"),
        errorPath: (0, codegen_1._)`""`,
        opts: this.opts,
        self: this
      };
      let sourceCode;
      try {
        this._compilations.add(sch);
        (0, validate_1.validateFunctionCode)(schemaCxt);
        gen.optimize(this.opts.code.optimize);
        const validateCode = gen.toString();
        sourceCode = `${gen.scopeRefs(names_1.default.scope)}return ${validateCode}`;
        if (this.opts.code.process)
          sourceCode = this.opts.code.process(sourceCode, sch);
        const makeValidate = new Function(`${names_1.default.self}`, `${names_1.default.scope}`, sourceCode);
        const validate = makeValidate(this, this.scope.get());
        this.scope.value(validateName, { ref: validate });
        validate.errors = null;
        validate.schema = sch.schema;
        validate.schemaEnv = sch;
        if (sch.$async)
          validate.$async = true;
        if (this.opts.code.source === true) {
          validate.source = { validateName, validateCode, scopeValues: gen._values };
        }
        if (this.opts.unevaluated) {
          const { props, items } = schemaCxt;
          validate.evaluated = {
            props: props instanceof codegen_1.Name ? void 0 : props,
            items: items instanceof codegen_1.Name ? void 0 : items,
            dynamicProps: props instanceof codegen_1.Name,
            dynamicItems: items instanceof codegen_1.Name
          };
          if (validate.source)
            validate.source.evaluated = (0, codegen_1.stringify)(validate.evaluated);
        }
        sch.validate = validate;
        return sch;
      } catch (e) {
        delete sch.validate;
        delete sch.validateName;
        if (sourceCode)
          this.logger.error("Error compiling schema, function code:", sourceCode);
        throw e;
      } finally {
        this._compilations.delete(sch);
      }
    }
    exports.compileSchema = compileSchema;
    function resolveRef(root, baseId, ref) {
      var _a3;
      ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, ref);
      const schOrFunc = root.refs[ref];
      if (schOrFunc)
        return schOrFunc;
      let _sch = resolve11.call(this, root, ref);
      if (_sch === void 0) {
        const schema = (_a3 = root.localRefs) === null || _a3 === void 0 ? void 0 : _a3[ref];
        const { schemaId } = this.opts;
        if (schema)
          _sch = new SchemaEnv({ schema, schemaId, root, baseId });
      }
      if (_sch === void 0)
        return;
      return root.refs[ref] = inlineOrCompile.call(this, _sch);
    }
    exports.resolveRef = resolveRef;
    function inlineOrCompile(sch) {
      if ((0, resolve_1.inlineRef)(sch.schema, this.opts.inlineRefs))
        return sch.schema;
      return sch.validate ? sch : compileSchema.call(this, sch);
    }
    function getCompilingSchema(schEnv) {
      for (const sch of this._compilations) {
        if (sameSchemaEnv(sch, schEnv))
          return sch;
      }
    }
    exports.getCompilingSchema = getCompilingSchema;
    function sameSchemaEnv(s1, s2) {
      return s1.schema === s2.schema && s1.root === s2.root && s1.baseId === s2.baseId;
    }
    function resolve11(root, ref) {
      let sch;
      while (typeof (sch = this.refs[ref]) == "string")
        ref = sch;
      return sch || this.schemas[ref] || resolveSchema.call(this, root, ref);
    }
    function resolveSchema(root, ref) {
      const p = this.opts.uriResolver.parse(ref);
      const refPath = (0, resolve_1._getFullPath)(this.opts.uriResolver, p);
      let baseId = (0, resolve_1.getFullPath)(this.opts.uriResolver, root.baseId, void 0);
      if (Object.keys(root.schema).length > 0 && refPath === baseId) {
        return getJsonPointer.call(this, p, root);
      }
      const id = (0, resolve_1.normalizeId)(refPath);
      const schOrRef = this.refs[id] || this.schemas[id];
      if (typeof schOrRef == "string") {
        const sch = resolveSchema.call(this, root, schOrRef);
        if (typeof (sch === null || sch === void 0 ? void 0 : sch.schema) !== "object")
          return;
        return getJsonPointer.call(this, p, sch);
      }
      if (typeof (schOrRef === null || schOrRef === void 0 ? void 0 : schOrRef.schema) !== "object")
        return;
      if (!schOrRef.validate)
        compileSchema.call(this, schOrRef);
      if (id === (0, resolve_1.normalizeId)(ref)) {
        const { schema } = schOrRef;
        const { schemaId } = this.opts;
        const schId = schema[schemaId];
        if (schId)
          baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
        return new SchemaEnv({ schema, schemaId, root, baseId });
      }
      return getJsonPointer.call(this, p, schOrRef);
    }
    exports.resolveSchema = resolveSchema;
    var PREVENT_SCOPE_CHANGE = /* @__PURE__ */ new Set([
      "properties",
      "patternProperties",
      "enum",
      "dependencies",
      "definitions"
    ]);
    function getJsonPointer(parsedRef, { baseId, schema, root }) {
      var _a3;
      if (((_a3 = parsedRef.fragment) === null || _a3 === void 0 ? void 0 : _a3[0]) !== "/")
        return;
      for (const part of parsedRef.fragment.slice(1).split("/")) {
        if (typeof schema === "boolean")
          return;
        const partSchema = schema[(0, util_1.unescapeFragment)(part)];
        if (partSchema === void 0)
          return;
        schema = partSchema;
        const schId = typeof schema === "object" && schema[this.opts.schemaId];
        if (!PREVENT_SCOPE_CHANGE.has(part) && schId) {
          baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
        }
      }
      let env;
      if (typeof schema != "boolean" && schema.$ref && !(0, util_1.schemaHasRulesButRef)(schema, this.RULES)) {
        const $ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schema.$ref);
        env = resolveSchema.call(this, root, $ref);
      }
      const { schemaId } = this.opts;
      env = env || new SchemaEnv({ schema, schemaId, root, baseId });
      if (env.schema !== env.root.schema)
        return env;
      return void 0;
    }
  }
});

// node_modules/ajv/dist/refs/data.json
var require_data = __commonJS({
  "node_modules/ajv/dist/refs/data.json"(exports, module) {
    module.exports = {
      $id: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#",
      description: "Meta-schema for $data reference (JSON AnySchema extension proposal)",
      type: "object",
      required: ["$data"],
      properties: {
        $data: {
          type: "string",
          anyOf: [{ format: "relative-json-pointer" }, { format: "json-pointer" }]
        }
      },
      additionalProperties: false
    };
  }
});

// node_modules/fast-uri/lib/utils.js
var require_utils = __commonJS({
  "node_modules/fast-uri/lib/utils.js"(exports, module) {
    "use strict";
    var isUUID = RegExp.prototype.test.bind(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu);
    var isIPv4 = RegExp.prototype.test.bind(/^(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)$/u);
    var isHexPair = RegExp.prototype.test.bind(/^[\da-f]{2}$/iu);
    var isUnreserved = RegExp.prototype.test.bind(/^[\da-z\-._~]$/iu);
    var isPathCharacter = RegExp.prototype.test.bind(/^[\da-z\-._~!$&'()*+,;=:@/]$/iu);
    function stringArrayToHexStripped(input) {
      let acc = "";
      let code = 0;
      let i = 0;
      for (i = 0; i < input.length; i++) {
        code = input[i].charCodeAt(0);
        if (code === 48) {
          continue;
        }
        if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
          return "";
        }
        acc += input[i];
        break;
      }
      for (i += 1; i < input.length; i++) {
        code = input[i].charCodeAt(0);
        if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
          return "";
        }
        acc += input[i];
      }
      return acc;
    }
    var nonSimpleDomain = RegExp.prototype.test.bind(/[^!"$&'()*+,\-.;=_`a-z{}~]/u);
    function consumeIsZone(buffer) {
      buffer.length = 0;
      return true;
    }
    function consumeHextets(buffer, address, output) {
      if (buffer.length) {
        const hex = stringArrayToHexStripped(buffer);
        if (hex !== "") {
          address.push(hex);
        } else {
          output.error = true;
          return false;
        }
        buffer.length = 0;
      }
      return true;
    }
    function getIPV6(input) {
      let tokenCount = 0;
      const output = { error: false, address: "", zone: "" };
      const address = [];
      const buffer = [];
      let endipv6Encountered = false;
      let endIpv6 = false;
      let consume = consumeHextets;
      for (let i = 0; i < input.length; i++) {
        const cursor = input[i];
        if (cursor === "[" || cursor === "]") {
          continue;
        }
        if (cursor === ":") {
          if (endipv6Encountered === true) {
            endIpv6 = true;
          }
          if (!consume(buffer, address, output)) {
            break;
          }
          if (++tokenCount > 7) {
            output.error = true;
            break;
          }
          if (i > 0 && input[i - 1] === ":") {
            endipv6Encountered = true;
          }
          address.push(":");
          continue;
        } else if (cursor === "%") {
          if (!consume(buffer, address, output)) {
            break;
          }
          consume = consumeIsZone;
        } else {
          buffer.push(cursor);
          continue;
        }
      }
      if (buffer.length) {
        if (consume === consumeIsZone) {
          output.zone = buffer.join("");
        } else if (endIpv6) {
          address.push(buffer.join(""));
        } else {
          address.push(stringArrayToHexStripped(buffer));
        }
      }
      output.address = address.join("");
      return output;
    }
    function normalizeIPv6(host) {
      if (findToken(host, ":") < 2) {
        return { host, isIPV6: false };
      }
      const ipv62 = getIPV6(host);
      if (!ipv62.error) {
        let newHost = ipv62.address;
        let escapedHost = ipv62.address;
        if (ipv62.zone) {
          newHost += "%" + ipv62.zone;
          escapedHost += "%25" + ipv62.zone;
        }
        return { host: newHost, isIPV6: true, escapedHost };
      } else {
        return { host, isIPV6: false };
      }
    }
    function findToken(str, token) {
      let ind = 0;
      for (let i = 0; i < str.length; i++) {
        if (str[i] === token) ind++;
      }
      return ind;
    }
    function removeDotSegments(path) {
      let input = path;
      const output = [];
      let nextSlash = -1;
      let len = 0;
      while (len = input.length) {
        if (len === 1) {
          if (input === ".") {
            break;
          } else if (input === "/") {
            output.push("/");
            break;
          } else {
            output.push(input);
            break;
          }
        } else if (len === 2) {
          if (input[0] === ".") {
            if (input[1] === ".") {
              break;
            } else if (input[1] === "/") {
              input = input.slice(2);
              continue;
            }
          } else if (input[0] === "/") {
            if (input[1] === "." || input[1] === "/") {
              output.push("/");
              break;
            }
          }
        } else if (len === 3) {
          if (input === "/..") {
            if (output.length !== 0) {
              output.pop();
            }
            output.push("/");
            break;
          }
        }
        if (input[0] === ".") {
          if (input[1] === ".") {
            if (input[2] === "/") {
              input = input.slice(3);
              continue;
            }
          } else if (input[1] === "/") {
            input = input.slice(2);
            continue;
          }
        } else if (input[0] === "/") {
          if (input[1] === ".") {
            if (input[2] === "/") {
              input = input.slice(2);
              continue;
            } else if (input[2] === ".") {
              if (input[3] === "/") {
                input = input.slice(3);
                if (output.length !== 0) {
                  output.pop();
                }
                continue;
              }
            }
          }
        }
        if ((nextSlash = input.indexOf("/", 1)) === -1) {
          output.push(input);
          break;
        } else {
          output.push(input.slice(0, nextSlash));
          input = input.slice(nextSlash);
        }
      }
      return output.join("");
    }
    var HOST_DELIMS = { "@": "%40", "/": "%2F", "?": "%3F", "#": "%23", ":": "%3A" };
    var HOST_DELIM_RE = /[@/?#:]/g;
    var HOST_DELIM_NO_COLON_RE = /[@/?#]/g;
    function reescapeHostDelimiters(host, isIP) {
      const re = isIP ? HOST_DELIM_NO_COLON_RE : HOST_DELIM_RE;
      re.lastIndex = 0;
      return host.replace(re, (ch) => HOST_DELIMS[ch]);
    }
    function normalizePercentEncoding(input, decodeUnreserved = false) {
      if (input.indexOf("%") === -1) {
        return input;
      }
      let output = "";
      for (let i = 0; i < input.length; i++) {
        if (input[i] === "%" && i + 2 < input.length) {
          const hex = input.slice(i + 1, i + 3);
          if (isHexPair(hex)) {
            const normalizedHex = hex.toUpperCase();
            const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
            if (decodeUnreserved && isUnreserved(decoded)) {
              output += decoded;
            } else {
              output += "%" + normalizedHex;
            }
            i += 2;
            continue;
          }
        }
        output += input[i];
      }
      return output;
    }
    function normalizePathEncoding(input) {
      let output = "";
      for (let i = 0; i < input.length; i++) {
        if (input[i] === "%" && i + 2 < input.length) {
          const hex = input.slice(i + 1, i + 3);
          if (isHexPair(hex)) {
            const normalizedHex = hex.toUpperCase();
            const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
            if (decoded !== "." && isUnreserved(decoded)) {
              output += decoded;
            } else {
              output += "%" + normalizedHex;
            }
            i += 2;
            continue;
          }
        }
        if (isPathCharacter(input[i])) {
          output += input[i];
        } else {
          output += escape(input[i]);
        }
      }
      return output;
    }
    function escapePreservingEscapes(input) {
      let output = "";
      for (let i = 0; i < input.length; i++) {
        if (input[i] === "%" && i + 2 < input.length) {
          const hex = input.slice(i + 1, i + 3);
          if (isHexPair(hex)) {
            output += "%" + hex.toUpperCase();
            i += 2;
            continue;
          }
        }
        output += escape(input[i]);
      }
      return output;
    }
    function recomposeAuthority(component) {
      const uriTokens = [];
      if (component.userinfo !== void 0) {
        uriTokens.push(component.userinfo);
        uriTokens.push("@");
      }
      if (component.host !== void 0) {
        let host = unescape(component.host);
        if (!isIPv4(host)) {
          const ipV6res = normalizeIPv6(host);
          if (ipV6res.isIPV6 === true) {
            host = `[${ipV6res.escapedHost}]`;
          } else {
            host = reescapeHostDelimiters(host, false);
          }
        }
        uriTokens.push(host);
      }
      if (typeof component.port === "number" || typeof component.port === "string") {
        uriTokens.push(":");
        uriTokens.push(String(component.port));
      }
      return uriTokens.length ? uriTokens.join("") : void 0;
    }
    module.exports = {
      nonSimpleDomain,
      recomposeAuthority,
      reescapeHostDelimiters,
      normalizePercentEncoding,
      normalizePathEncoding,
      escapePreservingEscapes,
      removeDotSegments,
      isIPv4,
      isUUID,
      normalizeIPv6,
      stringArrayToHexStripped
    };
  }
});

// node_modules/fast-uri/lib/schemes.js
var require_schemes = __commonJS({
  "node_modules/fast-uri/lib/schemes.js"(exports, module) {
    "use strict";
    var { isUUID } = require_utils();
    var URN_REG = /([\da-z][\d\-a-z]{0,31}):((?:[\w!$'()*+,\-.:;=@]|%[\da-f]{2})+)/iu;
    var supportedSchemeNames = (
      /** @type {const} */
      [
        "http",
        "https",
        "ws",
        "wss",
        "urn",
        "urn:uuid"
      ]
    );
    function isValidSchemeName(name) {
      return supportedSchemeNames.indexOf(
        /** @type {*} */
        name
      ) !== -1;
    }
    function wsIsSecure(wsComponent) {
      if (wsComponent.secure === true) {
        return true;
      } else if (wsComponent.secure === false) {
        return false;
      } else if (wsComponent.scheme) {
        return wsComponent.scheme.length === 3 && (wsComponent.scheme[0] === "w" || wsComponent.scheme[0] === "W") && (wsComponent.scheme[1] === "s" || wsComponent.scheme[1] === "S") && (wsComponent.scheme[2] === "s" || wsComponent.scheme[2] === "S");
      } else {
        return false;
      }
    }
    function httpParse(component) {
      if (!component.host) {
        component.error = component.error || "HTTP URIs must have a host.";
      }
      return component;
    }
    function httpSerialize(component) {
      const secure = String(component.scheme).toLowerCase() === "https";
      if (component.port === (secure ? 443 : 80) || component.port === "") {
        component.port = void 0;
      }
      if (!component.path) {
        component.path = "/";
      }
      return component;
    }
    function wsParse(wsComponent) {
      wsComponent.secure = wsIsSecure(wsComponent);
      wsComponent.resourceName = (wsComponent.path || "/") + (wsComponent.query ? "?" + wsComponent.query : "");
      wsComponent.path = void 0;
      wsComponent.query = void 0;
      return wsComponent;
    }
    function wsSerialize(wsComponent) {
      if (wsComponent.port === (wsIsSecure(wsComponent) ? 443 : 80) || wsComponent.port === "") {
        wsComponent.port = void 0;
      }
      if (typeof wsComponent.secure === "boolean") {
        wsComponent.scheme = wsComponent.secure ? "wss" : "ws";
        wsComponent.secure = void 0;
      }
      if (wsComponent.resourceName) {
        const [path, query] = wsComponent.resourceName.split("?");
        wsComponent.path = path && path !== "/" ? path : void 0;
        wsComponent.query = query;
        wsComponent.resourceName = void 0;
      }
      wsComponent.fragment = void 0;
      return wsComponent;
    }
    function urnParse(urnComponent, options) {
      if (!urnComponent.path) {
        urnComponent.error = "URN can not be parsed";
        return urnComponent;
      }
      const matches = urnComponent.path.match(URN_REG);
      if (matches) {
        const scheme = options.scheme || urnComponent.scheme || "urn";
        urnComponent.nid = matches[1].toLowerCase();
        urnComponent.nss = matches[2];
        const urnScheme = `${scheme}:${options.nid || urnComponent.nid}`;
        const schemeHandler = getSchemeHandler(urnScheme);
        urnComponent.path = void 0;
        if (schemeHandler) {
          urnComponent = schemeHandler.parse(urnComponent, options);
        }
      } else {
        urnComponent.error = urnComponent.error || "URN can not be parsed.";
      }
      return urnComponent;
    }
    function urnSerialize(urnComponent, options) {
      if (urnComponent.nid === void 0) {
        throw new Error("URN without nid cannot be serialized");
      }
      const scheme = options.scheme || urnComponent.scheme || "urn";
      const nid = urnComponent.nid.toLowerCase();
      const urnScheme = `${scheme}:${options.nid || nid}`;
      const schemeHandler = getSchemeHandler(urnScheme);
      if (schemeHandler) {
        urnComponent = schemeHandler.serialize(urnComponent, options);
      }
      const uriComponent = urnComponent;
      const nss = urnComponent.nss;
      uriComponent.path = `${nid || options.nid}:${nss}`;
      options.skipEscape = true;
      return uriComponent;
    }
    function urnuuidParse(urnComponent, options) {
      const uuidComponent = urnComponent;
      uuidComponent.uuid = uuidComponent.nss;
      uuidComponent.nss = void 0;
      if (!options.tolerant && (!uuidComponent.uuid || !isUUID(uuidComponent.uuid))) {
        uuidComponent.error = uuidComponent.error || "UUID is not valid.";
      }
      return uuidComponent;
    }
    function urnuuidSerialize(uuidComponent) {
      const urnComponent = uuidComponent;
      urnComponent.nss = (uuidComponent.uuid || "").toLowerCase();
      return urnComponent;
    }
    var http = (
      /** @type {SchemeHandler} */
      {
        scheme: "http",
        domainHost: true,
        parse: httpParse,
        serialize: httpSerialize
      }
    );
    var https = (
      /** @type {SchemeHandler} */
      {
        scheme: "https",
        domainHost: http.domainHost,
        parse: httpParse,
        serialize: httpSerialize
      }
    );
    var ws = (
      /** @type {SchemeHandler} */
      {
        scheme: "ws",
        domainHost: true,
        parse: wsParse,
        serialize: wsSerialize
      }
    );
    var wss = (
      /** @type {SchemeHandler} */
      {
        scheme: "wss",
        domainHost: ws.domainHost,
        parse: ws.parse,
        serialize: ws.serialize
      }
    );
    var urn = (
      /** @type {SchemeHandler} */
      {
        scheme: "urn",
        parse: urnParse,
        serialize: urnSerialize,
        skipNormalize: true
      }
    );
    var urnuuid = (
      /** @type {SchemeHandler} */
      {
        scheme: "urn:uuid",
        parse: urnuuidParse,
        serialize: urnuuidSerialize,
        skipNormalize: true
      }
    );
    var SCHEMES = (
      /** @type {Record<SchemeName, SchemeHandler>} */
      {
        http,
        https,
        ws,
        wss,
        urn,
        "urn:uuid": urnuuid
      }
    );
    Object.setPrototypeOf(SCHEMES, null);
    function getSchemeHandler(scheme) {
      return scheme && (SCHEMES[
        /** @type {SchemeName} */
        scheme
      ] || SCHEMES[
        /** @type {SchemeName} */
        scheme.toLowerCase()
      ]) || void 0;
    }
    module.exports = {
      wsIsSecure,
      SCHEMES,
      isValidSchemeName,
      getSchemeHandler
    };
  }
});

// node_modules/fast-uri/index.js
var require_fast_uri = __commonJS({
  "node_modules/fast-uri/index.js"(exports, module) {
    "use strict";
    var { normalizeIPv6, removeDotSegments, recomposeAuthority, normalizePercentEncoding, normalizePathEncoding, escapePreservingEscapes, reescapeHostDelimiters, isIPv4, nonSimpleDomain } = require_utils();
    var { SCHEMES, getSchemeHandler } = require_schemes();
    function normalize(uri, options) {
      if (typeof uri === "string") {
        uri = /** @type {T} */
        normalizeString(uri, options);
      } else if (typeof uri === "object") {
        uri = /** @type {T} */
        parse3(serialize(uri, options), options);
      }
      return uri;
    }
    function resolve11(baseURI, relativeURI, options) {
      const schemelessOptions = options ? Object.assign({ scheme: "null" }, options) : { scheme: "null" };
      const resolved = resolveComponent(parse3(baseURI, schemelessOptions), parse3(relativeURI, schemelessOptions), schemelessOptions, true);
      schemelessOptions.skipEscape = true;
      return serialize(resolved, schemelessOptions);
    }
    function resolveComponent(base, relative8, options, skipNormalization) {
      const target = {};
      if (!skipNormalization) {
        base = parse3(serialize(base, options), options);
        relative8 = parse3(serialize(relative8, options), options);
      }
      options = options || {};
      if (!options.tolerant && relative8.scheme) {
        target.scheme = relative8.scheme;
        target.userinfo = relative8.userinfo;
        target.host = relative8.host;
        target.port = relative8.port;
        target.path = removeDotSegments(relative8.path || "");
        target.query = relative8.query;
      } else {
        if (relative8.userinfo !== void 0 || relative8.host !== void 0 || relative8.port !== void 0) {
          target.userinfo = relative8.userinfo;
          target.host = relative8.host;
          target.port = relative8.port;
          target.path = removeDotSegments(relative8.path || "");
          target.query = relative8.query;
        } else {
          if (!relative8.path) {
            target.path = base.path;
            if (relative8.query !== void 0) {
              target.query = relative8.query;
            } else {
              target.query = base.query;
            }
          } else {
            if (relative8.path[0] === "/") {
              target.path = removeDotSegments(relative8.path);
            } else {
              if ((base.userinfo !== void 0 || base.host !== void 0 || base.port !== void 0) && !base.path) {
                target.path = "/" + relative8.path;
              } else if (!base.path) {
                target.path = relative8.path;
              } else {
                target.path = base.path.slice(0, base.path.lastIndexOf("/") + 1) + relative8.path;
              }
              target.path = removeDotSegments(target.path);
            }
            target.query = relative8.query;
          }
          target.userinfo = base.userinfo;
          target.host = base.host;
          target.port = base.port;
        }
        target.scheme = base.scheme;
      }
      target.fragment = relative8.fragment;
      return target;
    }
    function equal(uriA, uriB, options) {
      const normalizedA = normalizeComparableURI(uriA, options);
      const normalizedB = normalizeComparableURI(uriB, options);
      return normalizedA !== void 0 && normalizedB !== void 0 && normalizedA.toLowerCase() === normalizedB.toLowerCase();
    }
    function serialize(cmpts, opts) {
      const component = {
        host: cmpts.host,
        scheme: cmpts.scheme,
        userinfo: cmpts.userinfo,
        port: cmpts.port,
        path: cmpts.path,
        query: cmpts.query,
        nid: cmpts.nid,
        nss: cmpts.nss,
        uuid: cmpts.uuid,
        fragment: cmpts.fragment,
        reference: cmpts.reference,
        resourceName: cmpts.resourceName,
        secure: cmpts.secure,
        error: ""
      };
      const options = Object.assign({}, opts);
      const uriTokens = [];
      const schemeHandler = getSchemeHandler(options.scheme || component.scheme);
      if (schemeHandler && schemeHandler.serialize) schemeHandler.serialize(component, options);
      if (component.path !== void 0) {
        if (!options.skipEscape) {
          component.path = escapePreservingEscapes(component.path);
          if (component.scheme !== void 0) {
            component.path = component.path.split("%3A").join(":");
          }
        } else {
          component.path = normalizePercentEncoding(component.path);
        }
      }
      if (options.reference !== "suffix" && component.scheme) {
        uriTokens.push(component.scheme, ":");
      }
      const authority2 = recomposeAuthority(component);
      if (authority2 !== void 0) {
        if (options.reference !== "suffix") {
          uriTokens.push("//");
        }
        uriTokens.push(authority2);
        if (component.path && component.path[0] !== "/") {
          uriTokens.push("/");
        }
      }
      if (component.path !== void 0) {
        let s = component.path;
        if (!options.absolutePath && (!schemeHandler || !schemeHandler.absolutePath)) {
          s = removeDotSegments(s);
        }
        if (authority2 === void 0 && s[0] === "/" && s[1] === "/") {
          s = "/%2F" + s.slice(2);
        }
        uriTokens.push(s);
      }
      if (component.query !== void 0) {
        uriTokens.push("?", component.query);
      }
      if (component.fragment !== void 0) {
        uriTokens.push("#", component.fragment);
      }
      return uriTokens.join("");
    }
    var URI_PARSE = /^(?:([^#/:?]+):)?(?:\/\/((?:([^#/?@]*)@)?(\[[^#/?\]]+\]|[^#/:?]*)(?::(\d*))?))?([^#?]*)(?:\?([^#]*))?(?:#((?:.|[\n\r])*))?/u;
    function getParseError(parsed, matches) {
      if (matches[2] !== void 0 && parsed.path && parsed.path[0] !== "/") {
        return 'URI path must start with "/" when authority is present.';
      }
      if (typeof parsed.port === "number" && (parsed.port < 0 || parsed.port > 65535)) {
        return "URI port is malformed.";
      }
      return void 0;
    }
    function parseWithStatus(uri, opts) {
      const options = Object.assign({}, opts);
      const parsed = {
        scheme: void 0,
        userinfo: void 0,
        host: "",
        port: void 0,
        path: "",
        query: void 0,
        fragment: void 0
      };
      let malformedAuthorityOrPort = false;
      let isIP = false;
      if (options.reference === "suffix") {
        if (options.scheme) {
          uri = options.scheme + ":" + uri;
        } else {
          uri = "//" + uri;
        }
      }
      const matches = uri.match(URI_PARSE);
      if (matches) {
        parsed.scheme = matches[1];
        parsed.userinfo = matches[3];
        parsed.host = matches[4];
        parsed.port = parseInt(matches[5], 10);
        parsed.path = matches[6] || "";
        parsed.query = matches[7];
        parsed.fragment = matches[8];
        if (isNaN(parsed.port)) {
          parsed.port = matches[5];
        }
        const parseError = getParseError(parsed, matches);
        if (parseError !== void 0) {
          parsed.error = parsed.error || parseError;
          malformedAuthorityOrPort = true;
        }
        if (parsed.host) {
          const ipv4result = isIPv4(parsed.host);
          if (ipv4result === false) {
            const ipv6result = normalizeIPv6(parsed.host);
            parsed.host = ipv6result.host.toLowerCase();
            isIP = ipv6result.isIPV6;
          } else {
            isIP = true;
          }
        }
        if (parsed.scheme === void 0 && parsed.userinfo === void 0 && parsed.host === void 0 && parsed.port === void 0 && parsed.query === void 0 && !parsed.path) {
          parsed.reference = "same-document";
        } else if (parsed.scheme === void 0) {
          parsed.reference = "relative";
        } else if (parsed.fragment === void 0) {
          parsed.reference = "absolute";
        } else {
          parsed.reference = "uri";
        }
        if (options.reference && options.reference !== "suffix" && options.reference !== parsed.reference) {
          parsed.error = parsed.error || "URI is not a " + options.reference + " reference.";
        }
        const schemeHandler = getSchemeHandler(options.scheme || parsed.scheme);
        if (!options.unicodeSupport && (!schemeHandler || !schemeHandler.unicodeSupport)) {
          if (parsed.host && (options.domainHost || schemeHandler && schemeHandler.domainHost) && isIP === false && nonSimpleDomain(parsed.host)) {
            try {
              parsed.host = URL.domainToASCII(parsed.host.toLowerCase());
            } catch (e) {
              parsed.error = parsed.error || "Host's domain name can not be converted to ASCII: " + e;
            }
          }
        }
        if (!schemeHandler || schemeHandler && !schemeHandler.skipNormalize) {
          if (uri.indexOf("%") !== -1) {
            if (parsed.scheme !== void 0) {
              parsed.scheme = unescape(parsed.scheme);
            }
            if (parsed.host !== void 0) {
              parsed.host = reescapeHostDelimiters(unescape(parsed.host), isIP);
            }
          }
          if (parsed.path) {
            parsed.path = normalizePathEncoding(parsed.path);
          }
          if (parsed.fragment) {
            try {
              parsed.fragment = encodeURI(decodeURIComponent(parsed.fragment));
            } catch {
              parsed.error = parsed.error || "URI malformed";
            }
          }
        }
        if (schemeHandler && schemeHandler.parse) {
          schemeHandler.parse(parsed, options);
        }
      } else {
        parsed.error = parsed.error || "URI can not be parsed.";
      }
      return { parsed, malformedAuthorityOrPort };
    }
    function parse3(uri, opts) {
      return parseWithStatus(uri, opts).parsed;
    }
    function normalizeString(uri, opts) {
      return normalizeStringWithStatus(uri, opts).normalized;
    }
    function normalizeStringWithStatus(uri, opts) {
      const { parsed, malformedAuthorityOrPort } = parseWithStatus(uri, opts);
      return {
        normalized: malformedAuthorityOrPort ? uri : serialize(parsed, opts),
        malformedAuthorityOrPort
      };
    }
    function normalizeComparableURI(uri, opts) {
      if (typeof uri === "string") {
        const { normalized, malformedAuthorityOrPort } = normalizeStringWithStatus(uri, opts);
        return malformedAuthorityOrPort ? void 0 : normalized;
      }
      if (typeof uri === "object") {
        return serialize(uri, opts);
      }
    }
    var fastUri = {
      SCHEMES,
      normalize,
      resolve: resolve11,
      resolveComponent,
      equal,
      serialize,
      parse: parse3
    };
    module.exports = fastUri;
    module.exports.default = fastUri;
    module.exports.fastUri = fastUri;
  }
});

// node_modules/ajv/dist/runtime/uri.js
var require_uri = __commonJS({
  "node_modules/ajv/dist/runtime/uri.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var uri = require_fast_uri();
    uri.code = 'require("ajv/dist/runtime/uri").default';
    exports.default = uri;
  }
});

// node_modules/ajv/dist/core.js
var require_core = __commonJS({
  "node_modules/ajv/dist/core.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = void 0;
    var validate_1 = require_validate();
    Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
      return validate_1.KeywordCxt;
    } });
    var codegen_1 = require_codegen();
    Object.defineProperty(exports, "_", { enumerable: true, get: function() {
      return codegen_1._;
    } });
    Object.defineProperty(exports, "str", { enumerable: true, get: function() {
      return codegen_1.str;
    } });
    Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
      return codegen_1.stringify;
    } });
    Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
      return codegen_1.nil;
    } });
    Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
      return codegen_1.Name;
    } });
    Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
      return codegen_1.CodeGen;
    } });
    var validation_error_1 = require_validation_error();
    var ref_error_1 = require_ref_error();
    var rules_1 = require_rules();
    var compile_1 = require_compile();
    var codegen_2 = require_codegen();
    var resolve_1 = require_resolve();
    var dataType_1 = require_dataType();
    var util_1 = require_util();
    var $dataRefSchema = require_data();
    var uri_1 = require_uri();
    var defaultRegExp = (str, flags) => new RegExp(str, flags);
    defaultRegExp.code = "new RegExp";
    var META_IGNORE_OPTIONS = ["removeAdditional", "useDefaults", "coerceTypes"];
    var EXT_SCOPE_NAMES = /* @__PURE__ */ new Set([
      "validate",
      "serialize",
      "parse",
      "wrapper",
      "root",
      "schema",
      "keyword",
      "pattern",
      "formats",
      "validate$data",
      "func",
      "obj",
      "Error"
    ]);
    var removedOptions = {
      errorDataPath: "",
      format: "`validateFormats: false` can be used instead.",
      nullable: '"nullable" keyword is supported by default.',
      jsonPointers: "Deprecated jsPropertySyntax can be used instead.",
      extendRefs: "Deprecated ignoreKeywordsWithRef can be used instead.",
      missingRefs: "Pass empty schema with $id that should be ignored to ajv.addSchema.",
      processCode: "Use option `code: {process: (code, schemaEnv: object) => string}`",
      sourceCode: "Use option `code: {source: true}`",
      strictDefaults: "It is default now, see option `strict`.",
      strictKeywords: "It is default now, see option `strict`.",
      uniqueItems: '"uniqueItems" keyword is always validated.',
      unknownFormats: "Disable strict mode or pass `true` to `ajv.addFormat` (or `formats` option).",
      cache: "Map is used as cache, schema object as key.",
      serialize: "Map is used as cache, schema object as key.",
      ajvErrors: "It is default now."
    };
    var deprecatedOptions = {
      ignoreKeywordsWithRef: "",
      jsPropertySyntax: "",
      unicode: '"minLength"/"maxLength" account for unicode characters by default.'
    };
    var MAX_EXPRESSION = 200;
    function requiredOptions(o) {
      var _a3, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0;
      const s = o.strict;
      const _optz = (_a3 = o.code) === null || _a3 === void 0 ? void 0 : _a3.optimize;
      const optimize = _optz === true || _optz === void 0 ? 1 : _optz || 0;
      const regExp = (_c = (_b = o.code) === null || _b === void 0 ? void 0 : _b.regExp) !== null && _c !== void 0 ? _c : defaultRegExp;
      const uriResolver = (_d = o.uriResolver) !== null && _d !== void 0 ? _d : uri_1.default;
      return {
        strictSchema: (_f = (_e = o.strictSchema) !== null && _e !== void 0 ? _e : s) !== null && _f !== void 0 ? _f : true,
        strictNumbers: (_h = (_g = o.strictNumbers) !== null && _g !== void 0 ? _g : s) !== null && _h !== void 0 ? _h : true,
        strictTypes: (_k = (_j = o.strictTypes) !== null && _j !== void 0 ? _j : s) !== null && _k !== void 0 ? _k : "log",
        strictTuples: (_m = (_l = o.strictTuples) !== null && _l !== void 0 ? _l : s) !== null && _m !== void 0 ? _m : "log",
        strictRequired: (_p = (_o = o.strictRequired) !== null && _o !== void 0 ? _o : s) !== null && _p !== void 0 ? _p : false,
        code: o.code ? { ...o.code, optimize, regExp } : { optimize, regExp },
        loopRequired: (_q = o.loopRequired) !== null && _q !== void 0 ? _q : MAX_EXPRESSION,
        loopEnum: (_r = o.loopEnum) !== null && _r !== void 0 ? _r : MAX_EXPRESSION,
        meta: (_s = o.meta) !== null && _s !== void 0 ? _s : true,
        messages: (_t = o.messages) !== null && _t !== void 0 ? _t : true,
        inlineRefs: (_u = o.inlineRefs) !== null && _u !== void 0 ? _u : true,
        schemaId: (_v = o.schemaId) !== null && _v !== void 0 ? _v : "$id",
        addUsedSchema: (_w = o.addUsedSchema) !== null && _w !== void 0 ? _w : true,
        validateSchema: (_x = o.validateSchema) !== null && _x !== void 0 ? _x : true,
        validateFormats: (_y = o.validateFormats) !== null && _y !== void 0 ? _y : true,
        unicodeRegExp: (_z = o.unicodeRegExp) !== null && _z !== void 0 ? _z : true,
        int32range: (_0 = o.int32range) !== null && _0 !== void 0 ? _0 : true,
        uriResolver
      };
    }
    var Ajv2 = class {
      constructor(opts = {}) {
        this.schemas = {};
        this.refs = {};
        this.formats = /* @__PURE__ */ Object.create(null);
        this._compilations = /* @__PURE__ */ new Set();
        this._loading = {};
        this._cache = /* @__PURE__ */ new Map();
        opts = this.opts = { ...opts, ...requiredOptions(opts) };
        const { es5, lines } = this.opts.code;
        this.scope = new codegen_2.ValueScope({ scope: {}, prefixes: EXT_SCOPE_NAMES, es5, lines });
        this.logger = getLogger(opts.logger);
        const formatOpt = opts.validateFormats;
        opts.validateFormats = false;
        this.RULES = (0, rules_1.getRules)();
        checkOptions.call(this, removedOptions, opts, "NOT SUPPORTED");
        checkOptions.call(this, deprecatedOptions, opts, "DEPRECATED", "warn");
        this._metaOpts = getMetaSchemaOptions.call(this);
        if (opts.formats)
          addInitialFormats.call(this);
        this._addVocabularies();
        this._addDefaultMetaSchema();
        if (opts.keywords)
          addInitialKeywords.call(this, opts.keywords);
        if (typeof opts.meta == "object")
          this.addMetaSchema(opts.meta);
        addInitialSchemas.call(this);
        opts.validateFormats = formatOpt;
      }
      _addVocabularies() {
        this.addKeyword("$async");
      }
      _addDefaultMetaSchema() {
        const { $data, meta: meta2, schemaId } = this.opts;
        let _dataRefSchema = $dataRefSchema;
        if (schemaId === "id") {
          _dataRefSchema = { ...$dataRefSchema };
          _dataRefSchema.id = _dataRefSchema.$id;
          delete _dataRefSchema.$id;
        }
        if (meta2 && $data)
          this.addMetaSchema(_dataRefSchema, _dataRefSchema[schemaId], false);
      }
      defaultMeta() {
        const { meta: meta2, schemaId } = this.opts;
        return this.opts.defaultMeta = typeof meta2 == "object" ? meta2[schemaId] || meta2 : void 0;
      }
      validate(schemaKeyRef, data) {
        let v;
        if (typeof schemaKeyRef == "string") {
          v = this.getSchema(schemaKeyRef);
          if (!v)
            throw new Error(`no schema with key or ref "${schemaKeyRef}"`);
        } else {
          v = this.compile(schemaKeyRef);
        }
        const valid = v(data);
        if (!("$async" in v))
          this.errors = v.errors;
        return valid;
      }
      compile(schema, _meta) {
        const sch = this._addSchema(schema, _meta);
        return sch.validate || this._compileSchemaEnv(sch);
      }
      compileAsync(schema, meta2) {
        if (typeof this.opts.loadSchema != "function") {
          throw new Error("options.loadSchema should be a function");
        }
        const { loadSchema } = this.opts;
        return runCompileAsync.call(this, schema, meta2);
        async function runCompileAsync(_schema, _meta) {
          await loadMetaSchema.call(this, _schema.$schema);
          const sch = this._addSchema(_schema, _meta);
          return sch.validate || _compileAsync.call(this, sch);
        }
        async function loadMetaSchema($ref) {
          if ($ref && !this.getSchema($ref)) {
            await runCompileAsync.call(this, { $ref }, true);
          }
        }
        async function _compileAsync(sch) {
          try {
            return this._compileSchemaEnv(sch);
          } catch (e) {
            if (!(e instanceof ref_error_1.default))
              throw e;
            checkLoaded.call(this, e);
            await loadMissingSchema.call(this, e.missingSchema);
            return _compileAsync.call(this, sch);
          }
        }
        function checkLoaded({ missingSchema: ref, missingRef }) {
          if (this.refs[ref]) {
            throw new Error(`AnySchema ${ref} is loaded but ${missingRef} cannot be resolved`);
          }
        }
        async function loadMissingSchema(ref) {
          const _schema = await _loadSchema.call(this, ref);
          if (!this.refs[ref])
            await loadMetaSchema.call(this, _schema.$schema);
          if (!this.refs[ref])
            this.addSchema(_schema, ref, meta2);
        }
        async function _loadSchema(ref) {
          const p = this._loading[ref];
          if (p)
            return p;
          try {
            return await (this._loading[ref] = loadSchema(ref));
          } finally {
            delete this._loading[ref];
          }
        }
      }
      // Adds schema to the instance
      addSchema(schema, key, _meta, _validateSchema = this.opts.validateSchema) {
        if (Array.isArray(schema)) {
          for (const sch of schema)
            this.addSchema(sch, void 0, _meta, _validateSchema);
          return this;
        }
        let id;
        if (typeof schema === "object") {
          const { schemaId } = this.opts;
          id = schema[schemaId];
          if (id !== void 0 && typeof id != "string") {
            throw new Error(`schema ${schemaId} must be string`);
          }
        }
        key = (0, resolve_1.normalizeId)(key || id);
        this._checkUnique(key);
        this.schemas[key] = this._addSchema(schema, _meta, key, _validateSchema, true);
        return this;
      }
      // Add schema that will be used to validate other schemas
      // options in META_IGNORE_OPTIONS are alway set to false
      addMetaSchema(schema, key, _validateSchema = this.opts.validateSchema) {
        this.addSchema(schema, key, true, _validateSchema);
        return this;
      }
      //  Validate schema against its meta-schema
      validateSchema(schema, throwOrLogError) {
        if (typeof schema == "boolean")
          return true;
        let $schema;
        $schema = schema.$schema;
        if ($schema !== void 0 && typeof $schema != "string") {
          throw new Error("$schema must be a string");
        }
        $schema = $schema || this.opts.defaultMeta || this.defaultMeta();
        if (!$schema) {
          this.logger.warn("meta-schema not available");
          this.errors = null;
          return true;
        }
        const valid = this.validate($schema, schema);
        if (!valid && throwOrLogError) {
          const message = "schema is invalid: " + this.errorsText();
          if (this.opts.validateSchema === "log")
            this.logger.error(message);
          else
            throw new Error(message);
        }
        return valid;
      }
      // Get compiled schema by `key` or `ref`.
      // (`key` that was passed to `addSchema` or full schema reference - `schema.$id` or resolved id)
      getSchema(keyRef) {
        let sch;
        while (typeof (sch = getSchEnv.call(this, keyRef)) == "string")
          keyRef = sch;
        if (sch === void 0) {
          const { schemaId } = this.opts;
          const root = new compile_1.SchemaEnv({ schema: {}, schemaId });
          sch = compile_1.resolveSchema.call(this, root, keyRef);
          if (!sch)
            return;
          this.refs[keyRef] = sch;
        }
        return sch.validate || this._compileSchemaEnv(sch);
      }
      // Remove cached schema(s).
      // If no parameter is passed all schemas but meta-schemas are removed.
      // If RegExp is passed all schemas with key/id matching pattern but meta-schemas are removed.
      // Even if schema is referenced by other schemas it still can be removed as other schemas have local references.
      removeSchema(schemaKeyRef) {
        if (schemaKeyRef instanceof RegExp) {
          this._removeAllSchemas(this.schemas, schemaKeyRef);
          this._removeAllSchemas(this.refs, schemaKeyRef);
          return this;
        }
        switch (typeof schemaKeyRef) {
          case "undefined":
            this._removeAllSchemas(this.schemas);
            this._removeAllSchemas(this.refs);
            this._cache.clear();
            return this;
          case "string": {
            const sch = getSchEnv.call(this, schemaKeyRef);
            if (typeof sch == "object")
              this._cache.delete(sch.schema);
            delete this.schemas[schemaKeyRef];
            delete this.refs[schemaKeyRef];
            return this;
          }
          case "object": {
            const cacheKey = schemaKeyRef;
            this._cache.delete(cacheKey);
            let id = schemaKeyRef[this.opts.schemaId];
            if (id) {
              id = (0, resolve_1.normalizeId)(id);
              delete this.schemas[id];
              delete this.refs[id];
            }
            return this;
          }
          default:
            throw new Error("ajv.removeSchema: invalid parameter");
        }
      }
      // add "vocabulary" - a collection of keywords
      addVocabulary(definitions) {
        for (const def of definitions)
          this.addKeyword(def);
        return this;
      }
      addKeyword(kwdOrDef, def) {
        let keyword;
        if (typeof kwdOrDef == "string") {
          keyword = kwdOrDef;
          if (typeof def == "object") {
            this.logger.warn("these parameters are deprecated, see docs for addKeyword");
            def.keyword = keyword;
          }
        } else if (typeof kwdOrDef == "object" && def === void 0) {
          def = kwdOrDef;
          keyword = def.keyword;
          if (Array.isArray(keyword) && !keyword.length) {
            throw new Error("addKeywords: keyword must be string or non-empty array");
          }
        } else {
          throw new Error("invalid addKeywords parameters");
        }
        checkKeyword.call(this, keyword, def);
        if (!def) {
          (0, util_1.eachItem)(keyword, (kwd) => addRule.call(this, kwd));
          return this;
        }
        keywordMetaschema.call(this, def);
        const definition = {
          ...def,
          type: (0, dataType_1.getJSONTypes)(def.type),
          schemaType: (0, dataType_1.getJSONTypes)(def.schemaType)
        };
        (0, util_1.eachItem)(keyword, definition.type.length === 0 ? (k) => addRule.call(this, k, definition) : (k) => definition.type.forEach((t) => addRule.call(this, k, definition, t)));
        return this;
      }
      getKeyword(keyword) {
        const rule = this.RULES.all[keyword];
        return typeof rule == "object" ? rule.definition : !!rule;
      }
      // Remove keyword
      removeKeyword(keyword) {
        const { RULES } = this;
        delete RULES.keywords[keyword];
        delete RULES.all[keyword];
        for (const group of RULES.rules) {
          const i = group.rules.findIndex((rule) => rule.keyword === keyword);
          if (i >= 0)
            group.rules.splice(i, 1);
        }
        return this;
      }
      // Add format
      addFormat(name, format) {
        if (typeof format == "string")
          format = new RegExp(format);
        this.formats[name] = format;
        return this;
      }
      errorsText(errors = this.errors, { separator = ", ", dataVar = "data" } = {}) {
        if (!errors || errors.length === 0)
          return "No errors";
        return errors.map((e) => `${dataVar}${e.instancePath} ${e.message}`).reduce((text, msg) => text + separator + msg);
      }
      $dataMetaSchema(metaSchema, keywordsJsonPointers) {
        const rules = this.RULES.all;
        metaSchema = JSON.parse(JSON.stringify(metaSchema));
        for (const jsonPointer of keywordsJsonPointers) {
          const segments = jsonPointer.split("/").slice(1);
          let keywords = metaSchema;
          for (const seg of segments)
            keywords = keywords[seg];
          for (const key in rules) {
            const rule = rules[key];
            if (typeof rule != "object")
              continue;
            const { $data } = rule.definition;
            const schema = keywords[key];
            if ($data && schema)
              keywords[key] = schemaOrData(schema);
          }
        }
        return metaSchema;
      }
      _removeAllSchemas(schemas, regex) {
        for (const keyRef in schemas) {
          const sch = schemas[keyRef];
          if (!regex || regex.test(keyRef)) {
            if (typeof sch == "string") {
              delete schemas[keyRef];
            } else if (sch && !sch.meta) {
              this._cache.delete(sch.schema);
              delete schemas[keyRef];
            }
          }
        }
      }
      _addSchema(schema, meta2, baseId, validateSchema = this.opts.validateSchema, addSchema = this.opts.addUsedSchema) {
        let id;
        const { schemaId } = this.opts;
        if (typeof schema == "object") {
          id = schema[schemaId];
        } else {
          if (this.opts.jtd)
            throw new Error("schema must be object");
          else if (typeof schema != "boolean")
            throw new Error("schema must be object or boolean");
        }
        let sch = this._cache.get(schema);
        if (sch !== void 0)
          return sch;
        baseId = (0, resolve_1.normalizeId)(id || baseId);
        const localRefs = resolve_1.getSchemaRefs.call(this, schema, baseId);
        sch = new compile_1.SchemaEnv({ schema, schemaId, meta: meta2, baseId, localRefs });
        this._cache.set(sch.schema, sch);
        if (addSchema && !baseId.startsWith("#")) {
          if (baseId)
            this._checkUnique(baseId);
          this.refs[baseId] = sch;
        }
        if (validateSchema)
          this.validateSchema(schema, true);
        return sch;
      }
      _checkUnique(id) {
        if (this.schemas[id] || this.refs[id]) {
          throw new Error(`schema with key or id "${id}" already exists`);
        }
      }
      _compileSchemaEnv(sch) {
        if (sch.meta)
          this._compileMetaSchema(sch);
        else
          compile_1.compileSchema.call(this, sch);
        if (!sch.validate)
          throw new Error("ajv implementation error");
        return sch.validate;
      }
      _compileMetaSchema(sch) {
        const currentOpts = this.opts;
        this.opts = this._metaOpts;
        try {
          compile_1.compileSchema.call(this, sch);
        } finally {
          this.opts = currentOpts;
        }
      }
    };
    Ajv2.ValidationError = validation_error_1.default;
    Ajv2.MissingRefError = ref_error_1.default;
    exports.default = Ajv2;
    function checkOptions(checkOpts, options, msg, log = "error") {
      for (const key in checkOpts) {
        const opt = key;
        if (opt in options)
          this.logger[log](`${msg}: option ${key}. ${checkOpts[opt]}`);
      }
    }
    function getSchEnv(keyRef) {
      keyRef = (0, resolve_1.normalizeId)(keyRef);
      return this.schemas[keyRef] || this.refs[keyRef];
    }
    function addInitialSchemas() {
      const optsSchemas = this.opts.schemas;
      if (!optsSchemas)
        return;
      if (Array.isArray(optsSchemas))
        this.addSchema(optsSchemas);
      else
        for (const key in optsSchemas)
          this.addSchema(optsSchemas[key], key);
    }
    function addInitialFormats() {
      for (const name in this.opts.formats) {
        const format = this.opts.formats[name];
        if (format)
          this.addFormat(name, format);
      }
    }
    function addInitialKeywords(defs) {
      if (Array.isArray(defs)) {
        this.addVocabulary(defs);
        return;
      }
      this.logger.warn("keywords option as map is deprecated, pass array");
      for (const keyword in defs) {
        const def = defs[keyword];
        if (!def.keyword)
          def.keyword = keyword;
        this.addKeyword(def);
      }
    }
    function getMetaSchemaOptions() {
      const metaOpts = { ...this.opts };
      for (const opt of META_IGNORE_OPTIONS)
        delete metaOpts[opt];
      return metaOpts;
    }
    var noLogs = { log() {
    }, warn() {
    }, error() {
    } };
    function getLogger(logger) {
      if (logger === false)
        return noLogs;
      if (logger === void 0)
        return console;
      if (logger.log && logger.warn && logger.error)
        return logger;
      throw new Error("logger must implement log, warn and error methods");
    }
    var KEYWORD_NAME = /^[a-z_$][a-z0-9_$:-]*$/i;
    function checkKeyword(keyword, def) {
      const { RULES } = this;
      (0, util_1.eachItem)(keyword, (kwd) => {
        if (RULES.keywords[kwd])
          throw new Error(`Keyword ${kwd} is already defined`);
        if (!KEYWORD_NAME.test(kwd))
          throw new Error(`Keyword ${kwd} has invalid name`);
      });
      if (!def)
        return;
      if (def.$data && !("code" in def || "validate" in def)) {
        throw new Error('$data keyword must have "code" or "validate" function');
      }
    }
    function addRule(keyword, definition, dataType) {
      var _a3;
      const post = definition === null || definition === void 0 ? void 0 : definition.post;
      if (dataType && post)
        throw new Error('keyword with "post" flag cannot have "type"');
      const { RULES } = this;
      let ruleGroup = post ? RULES.post : RULES.rules.find(({ type: t }) => t === dataType);
      if (!ruleGroup) {
        ruleGroup = { type: dataType, rules: [] };
        RULES.rules.push(ruleGroup);
      }
      RULES.keywords[keyword] = true;
      if (!definition)
        return;
      const rule = {
        keyword,
        definition: {
          ...definition,
          type: (0, dataType_1.getJSONTypes)(definition.type),
          schemaType: (0, dataType_1.getJSONTypes)(definition.schemaType)
        }
      };
      if (definition.before)
        addBeforeRule.call(this, ruleGroup, rule, definition.before);
      else
        ruleGroup.rules.push(rule);
      RULES.all[keyword] = rule;
      (_a3 = definition.implements) === null || _a3 === void 0 ? void 0 : _a3.forEach((kwd) => this.addKeyword(kwd));
    }
    function addBeforeRule(ruleGroup, rule, before) {
      const i = ruleGroup.rules.findIndex((_rule) => _rule.keyword === before);
      if (i >= 0) {
        ruleGroup.rules.splice(i, 0, rule);
      } else {
        ruleGroup.rules.push(rule);
        this.logger.warn(`rule ${before} is not defined`);
      }
    }
    function keywordMetaschema(def) {
      let { metaSchema } = def;
      if (metaSchema === void 0)
        return;
      if (def.$data && this.opts.$data)
        metaSchema = schemaOrData(metaSchema);
      def.validateSchema = this.compile(metaSchema, true);
    }
    var $dataRef = {
      $ref: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#"
    };
    function schemaOrData(schema) {
      return { anyOf: [schema, $dataRef] };
    }
  }
});

// node_modules/ajv/dist/vocabularies/core/id.js
var require_id = __commonJS({
  "node_modules/ajv/dist/vocabularies/core/id.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var def = {
      keyword: "id",
      code() {
        throw new Error('NOT SUPPORTED: keyword "id", use "$id" for schema ID');
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/core/ref.js
var require_ref = __commonJS({
  "node_modules/ajv/dist/vocabularies/core/ref.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.callRef = exports.getValidate = void 0;
    var ref_error_1 = require_ref_error();
    var code_1 = require_code2();
    var codegen_1 = require_codegen();
    var names_1 = require_names();
    var compile_1 = require_compile();
    var util_1 = require_util();
    var def = {
      keyword: "$ref",
      schemaType: "string",
      code(cxt) {
        const { gen, schema: $ref, it } = cxt;
        const { baseId, schemaEnv: env, validateName, opts, self } = it;
        const { root } = env;
        if (($ref === "#" || $ref === "#/") && baseId === root.baseId)
          return callRootRef();
        const schOrEnv = compile_1.resolveRef.call(self, root, baseId, $ref);
        if (schOrEnv === void 0)
          throw new ref_error_1.default(it.opts.uriResolver, baseId, $ref);
        if (schOrEnv instanceof compile_1.SchemaEnv)
          return callValidate(schOrEnv);
        return inlineRefSchema(schOrEnv);
        function callRootRef() {
          if (env === root)
            return callRef(cxt, validateName, env, env.$async);
          const rootName = gen.scopeValue("root", { ref: root });
          return callRef(cxt, (0, codegen_1._)`${rootName}.validate`, root, root.$async);
        }
        function callValidate(sch) {
          const v = getValidate(cxt, sch);
          callRef(cxt, v, sch, sch.$async);
        }
        function inlineRefSchema(sch) {
          const schName = gen.scopeValue("schema", opts.code.source === true ? { ref: sch, code: (0, codegen_1.stringify)(sch) } : { ref: sch });
          const valid = gen.name("valid");
          const schCxt = cxt.subschema({
            schema: sch,
            dataTypes: [],
            schemaPath: codegen_1.nil,
            topSchemaRef: schName,
            errSchemaPath: $ref
          }, valid);
          cxt.mergeEvaluated(schCxt);
          cxt.ok(valid);
        }
      }
    };
    function getValidate(cxt, sch) {
      const { gen } = cxt;
      return sch.validate ? gen.scopeValue("validate", { ref: sch.validate }) : (0, codegen_1._)`${gen.scopeValue("wrapper", { ref: sch })}.validate`;
    }
    exports.getValidate = getValidate;
    function callRef(cxt, v, sch, $async) {
      const { gen, it } = cxt;
      const { allErrors, schemaEnv: env, opts } = it;
      const passCxt = opts.passContext ? names_1.default.this : codegen_1.nil;
      if ($async)
        callAsyncRef();
      else
        callSyncRef();
      function callAsyncRef() {
        if (!env.$async)
          throw new Error("async schema referenced by sync schema");
        const valid = gen.let("valid");
        gen.try(() => {
          gen.code((0, codegen_1._)`await ${(0, code_1.callValidateCode)(cxt, v, passCxt)}`);
          addEvaluatedFrom(v);
          if (!allErrors)
            gen.assign(valid, true);
        }, (e) => {
          gen.if((0, codegen_1._)`!(${e} instanceof ${it.ValidationError})`, () => gen.throw(e));
          addErrorsFrom(e);
          if (!allErrors)
            gen.assign(valid, false);
        });
        cxt.ok(valid);
      }
      function callSyncRef() {
        cxt.result((0, code_1.callValidateCode)(cxt, v, passCxt), () => addEvaluatedFrom(v), () => addErrorsFrom(v));
      }
      function addErrorsFrom(source) {
        const errs = (0, codegen_1._)`${source}.errors`;
        gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`);
        gen.assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
      }
      function addEvaluatedFrom(source) {
        var _a3;
        if (!it.opts.unevaluated)
          return;
        const schEvaluated = (_a3 = sch === null || sch === void 0 ? void 0 : sch.validate) === null || _a3 === void 0 ? void 0 : _a3.evaluated;
        if (it.props !== true) {
          if (schEvaluated && !schEvaluated.dynamicProps) {
            if (schEvaluated.props !== void 0) {
              it.props = util_1.mergeEvaluated.props(gen, schEvaluated.props, it.props);
            }
          } else {
            const props = gen.var("props", (0, codegen_1._)`${source}.evaluated.props`);
            it.props = util_1.mergeEvaluated.props(gen, props, it.props, codegen_1.Name);
          }
        }
        if (it.items !== true) {
          if (schEvaluated && !schEvaluated.dynamicItems) {
            if (schEvaluated.items !== void 0) {
              it.items = util_1.mergeEvaluated.items(gen, schEvaluated.items, it.items);
            }
          } else {
            const items = gen.var("items", (0, codegen_1._)`${source}.evaluated.items`);
            it.items = util_1.mergeEvaluated.items(gen, items, it.items, codegen_1.Name);
          }
        }
      }
    }
    exports.callRef = callRef;
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/core/index.js
var require_core2 = __commonJS({
  "node_modules/ajv/dist/vocabularies/core/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var id_1 = require_id();
    var ref_1 = require_ref();
    var core = [
      "$schema",
      "$id",
      "$defs",
      "$vocabulary",
      { keyword: "$comment" },
      "definitions",
      id_1.default,
      ref_1.default
    ];
    exports.default = core;
  }
});

// node_modules/ajv/dist/vocabularies/validation/limitNumber.js
var require_limitNumber = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/limitNumber.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var ops = codegen_1.operators;
    var KWDs = {
      maximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
      minimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
      exclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
      exclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
    };
    var error2 = {
      message: ({ keyword, schemaCode }) => (0, codegen_1.str)`must be ${KWDs[keyword].okStr} ${schemaCode}`,
      params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
    };
    var def = {
      keyword: Object.keys(KWDs),
      type: "number",
      schemaType: "number",
      $data: true,
      error: error2,
      code(cxt) {
        const { keyword, data, schemaCode } = cxt;
        cxt.fail$data((0, codegen_1._)`${data} ${KWDs[keyword].fail} ${schemaCode} || isNaN(${data})`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/multipleOf.js
var require_multipleOf = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/multipleOf.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var error2 = {
      message: ({ schemaCode }) => (0, codegen_1.str)`must be multiple of ${schemaCode}`,
      params: ({ schemaCode }) => (0, codegen_1._)`{multipleOf: ${schemaCode}}`
    };
    var def = {
      keyword: "multipleOf",
      type: "number",
      schemaType: "number",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, schemaCode, it } = cxt;
        const prec = it.opts.multipleOfPrecision;
        const res = gen.let("res");
        const invalid = prec ? (0, codegen_1._)`Math.abs(Math.round(${res}) - ${res}) > 1e-${prec}` : (0, codegen_1._)`${res} !== parseInt(${res})`;
        cxt.fail$data((0, codegen_1._)`(${schemaCode} === 0 || (${res} = ${data}/${schemaCode}, ${invalid}))`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS({
  "node_modules/ajv/dist/runtime/ucs2length.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    function ucs2length(str) {
      const len = str.length;
      let length = 0;
      let pos = 0;
      let value;
      while (pos < len) {
        length++;
        value = str.charCodeAt(pos++);
        if (value >= 55296 && value <= 56319 && pos < len) {
          value = str.charCodeAt(pos);
          if ((value & 64512) === 56320)
            pos++;
        }
      }
      return length;
    }
    exports.default = ucs2length;
    ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
  }
});

// node_modules/ajv/dist/vocabularies/validation/limitLength.js
var require_limitLength = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/limitLength.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var ucs2length_1 = require_ucs2length();
    var error2 = {
      message({ keyword, schemaCode }) {
        const comp = keyword === "maxLength" ? "more" : "fewer";
        return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} characters`;
      },
      params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
    };
    var def = {
      keyword: ["maxLength", "minLength"],
      type: "string",
      schemaType: "number",
      $data: true,
      error: error2,
      code(cxt) {
        const { keyword, data, schemaCode, it } = cxt;
        const op = keyword === "maxLength" ? codegen_1.operators.GT : codegen_1.operators.LT;
        const len = it.opts.unicode === false ? (0, codegen_1._)`${data}.length` : (0, codegen_1._)`${(0, util_1.useFunc)(cxt.gen, ucs2length_1.default)}(${data})`;
        cxt.fail$data((0, codegen_1._)`${len} ${op} ${schemaCode}`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/pattern.js
var require_pattern = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/pattern.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var code_1 = require_code2();
    var util_1 = require_util();
    var codegen_1 = require_codegen();
    var error2 = {
      message: ({ schemaCode }) => (0, codegen_1.str)`must match pattern "${schemaCode}"`,
      params: ({ schemaCode }) => (0, codegen_1._)`{pattern: ${schemaCode}}`
    };
    var def = {
      keyword: "pattern",
      type: "string",
      schemaType: "string",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, $data, schema, schemaCode, it } = cxt;
        const u = it.opts.unicodeRegExp ? "u" : "";
        if ($data) {
          const { regExp } = it.opts.code;
          const regExpCode = regExp.code === "new RegExp" ? (0, codegen_1._)`new RegExp` : (0, util_1.useFunc)(gen, regExp);
          const valid = gen.let("valid");
          gen.try(() => gen.assign(valid, (0, codegen_1._)`${regExpCode}(${schemaCode}, ${u}).test(${data})`), () => gen.assign(valid, false));
          cxt.fail$data((0, codegen_1._)`!${valid}`);
        } else {
          const regExp = (0, code_1.usePattern)(cxt, schema);
          cxt.fail$data((0, codegen_1._)`!${regExp}.test(${data})`);
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/limitProperties.js
var require_limitProperties = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/limitProperties.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var error2 = {
      message({ keyword, schemaCode }) {
        const comp = keyword === "maxProperties" ? "more" : "fewer";
        return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} properties`;
      },
      params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
    };
    var def = {
      keyword: ["maxProperties", "minProperties"],
      type: "object",
      schemaType: "number",
      $data: true,
      error: error2,
      code(cxt) {
        const { keyword, data, schemaCode } = cxt;
        const op = keyword === "maxProperties" ? codegen_1.operators.GT : codegen_1.operators.LT;
        cxt.fail$data((0, codegen_1._)`Object.keys(${data}).length ${op} ${schemaCode}`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/required.js
var require_required = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/required.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var code_1 = require_code2();
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: ({ params: { missingProperty } }) => (0, codegen_1.str)`must have required property '${missingProperty}'`,
      params: ({ params: { missingProperty } }) => (0, codegen_1._)`{missingProperty: ${missingProperty}}`
    };
    var def = {
      keyword: "required",
      type: "object",
      schemaType: "array",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, schema, schemaCode, data, $data, it } = cxt;
        const { opts } = it;
        if (!$data && schema.length === 0)
          return;
        const useLoop = schema.length >= opts.loopRequired;
        if (it.allErrors)
          allErrorsMode();
        else
          exitOnErrorMode();
        if (opts.strictRequired) {
          const props = cxt.parentSchema.properties;
          const { definedProperties } = cxt.it;
          for (const requiredKey of schema) {
            if ((props === null || props === void 0 ? void 0 : props[requiredKey]) === void 0 && !definedProperties.has(requiredKey)) {
              const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
              const msg = `required property "${requiredKey}" is not defined at "${schemaPath}" (strictRequired)`;
              (0, util_1.checkStrictMode)(it, msg, it.opts.strictRequired);
            }
          }
        }
        function allErrorsMode() {
          if (useLoop || $data) {
            cxt.block$data(codegen_1.nil, loopAllRequired);
          } else {
            for (const prop of schema) {
              (0, code_1.checkReportMissingProp)(cxt, prop);
            }
          }
        }
        function exitOnErrorMode() {
          const missing = gen.let("missing");
          if (useLoop || $data) {
            const valid = gen.let("valid", true);
            cxt.block$data(valid, () => loopUntilMissing(missing, valid));
            cxt.ok(valid);
          } else {
            gen.if((0, code_1.checkMissingProp)(cxt, schema, missing));
            (0, code_1.reportMissingProp)(cxt, missing);
            gen.else();
          }
        }
        function loopAllRequired() {
          gen.forOf("prop", schemaCode, (prop) => {
            cxt.setParams({ missingProperty: prop });
            gen.if((0, code_1.noPropertyInData)(gen, data, prop, opts.ownProperties), () => cxt.error());
          });
        }
        function loopUntilMissing(missing, valid) {
          cxt.setParams({ missingProperty: missing });
          gen.forOf(missing, schemaCode, () => {
            gen.assign(valid, (0, code_1.propertyInData)(gen, data, missing, opts.ownProperties));
            gen.if((0, codegen_1.not)(valid), () => {
              cxt.error();
              gen.break();
            });
          }, codegen_1.nil);
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/limitItems.js
var require_limitItems = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/limitItems.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var error2 = {
      message({ keyword, schemaCode }) {
        const comp = keyword === "maxItems" ? "more" : "fewer";
        return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} items`;
      },
      params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
    };
    var def = {
      keyword: ["maxItems", "minItems"],
      type: "array",
      schemaType: "number",
      $data: true,
      error: error2,
      code(cxt) {
        const { keyword, data, schemaCode } = cxt;
        const op = keyword === "maxItems" ? codegen_1.operators.GT : codegen_1.operators.LT;
        cxt.fail$data((0, codegen_1._)`${data}.length ${op} ${schemaCode}`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/runtime/equal.js
var require_equal = __commonJS({
  "node_modules/ajv/dist/runtime/equal.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var equal = require_fast_deep_equal();
    equal.code = 'require("ajv/dist/runtime/equal").default';
    exports.default = equal;
  }
});

// node_modules/ajv/dist/vocabularies/validation/uniqueItems.js
var require_uniqueItems = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/uniqueItems.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var dataType_1 = require_dataType();
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var equal_1 = require_equal();
    var error2 = {
      message: ({ params: { i, j } }) => (0, codegen_1.str)`must NOT have duplicate items (items ## ${j} and ${i} are identical)`,
      params: ({ params: { i, j } }) => (0, codegen_1._)`{i: ${i}, j: ${j}}`
    };
    var def = {
      keyword: "uniqueItems",
      type: "array",
      schemaType: "boolean",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, $data, schema, parentSchema, schemaCode, it } = cxt;
        if (!$data && !schema)
          return;
        const valid = gen.let("valid");
        const itemTypes = parentSchema.items ? (0, dataType_1.getSchemaTypes)(parentSchema.items) : [];
        cxt.block$data(valid, validateUniqueItems, (0, codegen_1._)`${schemaCode} === false`);
        cxt.ok(valid);
        function validateUniqueItems() {
          const i = gen.let("i", (0, codegen_1._)`${data}.length`);
          const j = gen.let("j");
          cxt.setParams({ i, j });
          gen.assign(valid, true);
          gen.if((0, codegen_1._)`${i} > 1`, () => (canOptimize() ? loopN : loopN2)(i, j));
        }
        function canOptimize() {
          return itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array");
        }
        function loopN(i, j) {
          const item = gen.name("item");
          const wrongType = (0, dataType_1.checkDataTypes)(itemTypes, item, it.opts.strictNumbers, dataType_1.DataType.Wrong);
          const indices = gen.const("indices", (0, codegen_1._)`{}`);
          gen.for((0, codegen_1._)`;${i}--;`, () => {
            gen.let(item, (0, codegen_1._)`${data}[${i}]`);
            gen.if(wrongType, (0, codegen_1._)`continue`);
            if (itemTypes.length > 1)
              gen.if((0, codegen_1._)`typeof ${item} == "string"`, (0, codegen_1._)`${item} += "_"`);
            gen.if((0, codegen_1._)`typeof ${indices}[${item}] == "number"`, () => {
              gen.assign(j, (0, codegen_1._)`${indices}[${item}]`);
              cxt.error();
              gen.assign(valid, false).break();
            }).code((0, codegen_1._)`${indices}[${item}] = ${i}`);
          });
        }
        function loopN2(i, j) {
          const eql = (0, util_1.useFunc)(gen, equal_1.default);
          const outer = gen.name("outer");
          gen.label(outer).for((0, codegen_1._)`;${i}--;`, () => gen.for((0, codegen_1._)`${j} = ${i}; ${j}--;`, () => gen.if((0, codegen_1._)`${eql}(${data}[${i}], ${data}[${j}])`, () => {
            cxt.error();
            gen.assign(valid, false).break(outer);
          })));
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/const.js
var require_const = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/const.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var equal_1 = require_equal();
    var error2 = {
      message: "must be equal to constant",
      params: ({ schemaCode }) => (0, codegen_1._)`{allowedValue: ${schemaCode}}`
    };
    var def = {
      keyword: "const",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, $data, schemaCode, schema } = cxt;
        if ($data || schema && typeof schema == "object") {
          cxt.fail$data((0, codegen_1._)`!${(0, util_1.useFunc)(gen, equal_1.default)}(${data}, ${schemaCode})`);
        } else {
          cxt.fail((0, codegen_1._)`${schema} !== ${data}`);
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/enum.js
var require_enum = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/enum.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var equal_1 = require_equal();
    var error2 = {
      message: "must be equal to one of the allowed values",
      params: ({ schemaCode }) => (0, codegen_1._)`{allowedValues: ${schemaCode}}`
    };
    var def = {
      keyword: "enum",
      schemaType: "array",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, $data, schema, schemaCode, it } = cxt;
        if (!$data && schema.length === 0)
          throw new Error("enum must have non-empty array");
        const useLoop = schema.length >= it.opts.loopEnum;
        let eql;
        const getEql = () => eql !== null && eql !== void 0 ? eql : eql = (0, util_1.useFunc)(gen, equal_1.default);
        let valid;
        if (useLoop || $data) {
          valid = gen.let("valid");
          cxt.block$data(valid, loopEnum);
        } else {
          if (!Array.isArray(schema))
            throw new Error("ajv implementation error");
          const vSchema = gen.const("vSchema", schemaCode);
          valid = (0, codegen_1.or)(...schema.map((_x, i) => equalCode(vSchema, i)));
        }
        cxt.pass(valid);
        function loopEnum() {
          gen.assign(valid, false);
          gen.forOf("v", schemaCode, (v) => gen.if((0, codegen_1._)`${getEql()}(${data}, ${v})`, () => gen.assign(valid, true).break()));
        }
        function equalCode(vSchema, i) {
          const sch = schema[i];
          return typeof sch === "object" && sch !== null ? (0, codegen_1._)`${getEql()}(${data}, ${vSchema}[${i}])` : (0, codegen_1._)`${data} === ${sch}`;
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/validation/index.js
var require_validation = __commonJS({
  "node_modules/ajv/dist/vocabularies/validation/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var limitNumber_1 = require_limitNumber();
    var multipleOf_1 = require_multipleOf();
    var limitLength_1 = require_limitLength();
    var pattern_1 = require_pattern();
    var limitProperties_1 = require_limitProperties();
    var required_1 = require_required();
    var limitItems_1 = require_limitItems();
    var uniqueItems_1 = require_uniqueItems();
    var const_1 = require_const();
    var enum_1 = require_enum();
    var validation = [
      // number
      limitNumber_1.default,
      multipleOf_1.default,
      // string
      limitLength_1.default,
      pattern_1.default,
      // object
      limitProperties_1.default,
      required_1.default,
      // array
      limitItems_1.default,
      uniqueItems_1.default,
      // any
      { keyword: "type", schemaType: ["string", "array"] },
      { keyword: "nullable", schemaType: "boolean" },
      const_1.default,
      enum_1.default
    ];
    exports.default = validation;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/additionalItems.js
var require_additionalItems = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/additionalItems.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.validateAdditionalItems = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
      params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
    };
    var def = {
      keyword: "additionalItems",
      type: "array",
      schemaType: ["boolean", "object"],
      before: "uniqueItems",
      error: error2,
      code(cxt) {
        const { parentSchema, it } = cxt;
        const { items } = parentSchema;
        if (!Array.isArray(items)) {
          (0, util_1.checkStrictMode)(it, '"additionalItems" is ignored when "items" is not an array of schemas');
          return;
        }
        validateAdditionalItems(cxt, items);
      }
    };
    function validateAdditionalItems(cxt, items) {
      const { gen, schema, data, keyword, it } = cxt;
      it.items = true;
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      if (schema === false) {
        cxt.setParams({ len: items.length });
        cxt.pass((0, codegen_1._)`${len} <= ${items.length}`);
      } else if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
        const valid = gen.var("valid", (0, codegen_1._)`${len} <= ${items.length}`);
        gen.if((0, codegen_1.not)(valid), () => validateItems(valid));
        cxt.ok(valid);
      }
      function validateItems(valid) {
        gen.forRange("i", items.length, len, (i) => {
          cxt.subschema({ keyword, dataProp: i, dataPropType: util_1.Type.Num }, valid);
          if (!it.allErrors)
            gen.if((0, codegen_1.not)(valid), () => gen.break());
        });
      }
    }
    exports.validateAdditionalItems = validateAdditionalItems;
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/items.js
var require_items = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/items.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.validateTuple = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var code_1 = require_code2();
    var def = {
      keyword: "items",
      type: "array",
      schemaType: ["object", "array", "boolean"],
      before: "uniqueItems",
      code(cxt) {
        const { schema, it } = cxt;
        if (Array.isArray(schema))
          return validateTuple(cxt, "additionalItems", schema);
        it.items = true;
        if ((0, util_1.alwaysValidSchema)(it, schema))
          return;
        cxt.ok((0, code_1.validateArray)(cxt));
      }
    };
    function validateTuple(cxt, extraItems, schArr = cxt.schema) {
      const { gen, parentSchema, data, keyword, it } = cxt;
      checkStrictTuple(parentSchema);
      if (it.opts.unevaluated && schArr.length && it.items !== true) {
        it.items = util_1.mergeEvaluated.items(gen, schArr.length, it.items);
      }
      const valid = gen.name("valid");
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      schArr.forEach((sch, i) => {
        if ((0, util_1.alwaysValidSchema)(it, sch))
          return;
        gen.if((0, codegen_1._)`${len} > ${i}`, () => cxt.subschema({
          keyword,
          schemaProp: i,
          dataProp: i
        }, valid));
        cxt.ok(valid);
      });
      function checkStrictTuple(sch) {
        const { opts, errSchemaPath } = it;
        const l = schArr.length;
        const fullTuple = l === sch.minItems && (l === sch.maxItems || sch[extraItems] === false);
        if (opts.strictTuples && !fullTuple) {
          const msg = `"${keyword}" is ${l}-tuple, but minItems or maxItems/${extraItems} are not specified or different at path "${errSchemaPath}"`;
          (0, util_1.checkStrictMode)(it, msg, opts.strictTuples);
        }
      }
    }
    exports.validateTuple = validateTuple;
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/prefixItems.js
var require_prefixItems = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/prefixItems.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var items_1 = require_items();
    var def = {
      keyword: "prefixItems",
      type: "array",
      schemaType: ["array"],
      before: "uniqueItems",
      code: (cxt) => (0, items_1.validateTuple)(cxt, "items")
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/items2020.js
var require_items2020 = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/items2020.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var code_1 = require_code2();
    var additionalItems_1 = require_additionalItems();
    var error2 = {
      message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
      params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
    };
    var def = {
      keyword: "items",
      type: "array",
      schemaType: ["object", "boolean"],
      before: "uniqueItems",
      error: error2,
      code(cxt) {
        const { schema, parentSchema, it } = cxt;
        const { prefixItems } = parentSchema;
        it.items = true;
        if ((0, util_1.alwaysValidSchema)(it, schema))
          return;
        if (prefixItems)
          (0, additionalItems_1.validateAdditionalItems)(cxt, prefixItems);
        else
          cxt.ok((0, code_1.validateArray)(cxt));
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/contains.js
var require_contains = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/contains.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: ({ params: { min, max } }) => max === void 0 ? (0, codegen_1.str)`must contain at least ${min} valid item(s)` : (0, codegen_1.str)`must contain at least ${min} and no more than ${max} valid item(s)`,
      params: ({ params: { min, max } }) => max === void 0 ? (0, codegen_1._)`{minContains: ${min}}` : (0, codegen_1._)`{minContains: ${min}, maxContains: ${max}}`
    };
    var def = {
      keyword: "contains",
      type: "array",
      schemaType: ["object", "boolean"],
      before: "uniqueItems",
      trackErrors: true,
      error: error2,
      code(cxt) {
        const { gen, schema, parentSchema, data, it } = cxt;
        let min;
        let max;
        const { minContains, maxContains } = parentSchema;
        if (it.opts.next) {
          min = minContains === void 0 ? 1 : minContains;
          max = maxContains;
        } else {
          min = 1;
        }
        const len = gen.const("len", (0, codegen_1._)`${data}.length`);
        cxt.setParams({ min, max });
        if (max === void 0 && min === 0) {
          (0, util_1.checkStrictMode)(it, `"minContains" == 0 without "maxContains": "contains" keyword ignored`);
          return;
        }
        if (max !== void 0 && min > max) {
          (0, util_1.checkStrictMode)(it, `"minContains" > "maxContains" is always invalid`);
          cxt.fail();
          return;
        }
        if ((0, util_1.alwaysValidSchema)(it, schema)) {
          let cond = (0, codegen_1._)`${len} >= ${min}`;
          if (max !== void 0)
            cond = (0, codegen_1._)`${cond} && ${len} <= ${max}`;
          cxt.pass(cond);
          return;
        }
        it.items = true;
        const valid = gen.name("valid");
        if (max === void 0 && min === 1) {
          validateItems(valid, () => gen.if(valid, () => gen.break()));
        } else if (min === 0) {
          gen.let(valid, true);
          if (max !== void 0)
            gen.if((0, codegen_1._)`${data}.length > 0`, validateItemsWithCount);
        } else {
          gen.let(valid, false);
          validateItemsWithCount();
        }
        cxt.result(valid, () => cxt.reset());
        function validateItemsWithCount() {
          const schValid = gen.name("_valid");
          const count = gen.let("count", 0);
          validateItems(schValid, () => gen.if(schValid, () => checkLimits(count)));
        }
        function validateItems(_valid, block) {
          gen.forRange("i", 0, len, (i) => {
            cxt.subschema({
              keyword: "contains",
              dataProp: i,
              dataPropType: util_1.Type.Num,
              compositeRule: true
            }, _valid);
            block();
          });
        }
        function checkLimits(count) {
          gen.code((0, codegen_1._)`${count}++`);
          if (max === void 0) {
            gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true).break());
          } else {
            gen.if((0, codegen_1._)`${count} > ${max}`, () => gen.assign(valid, false).break());
            if (min === 1)
              gen.assign(valid, true);
            else
              gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true));
          }
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/dependencies.js
var require_dependencies = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/dependencies.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.validateSchemaDeps = exports.validatePropertyDeps = exports.error = void 0;
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var code_1 = require_code2();
    exports.error = {
      message: ({ params: { property, depsCount, deps } }) => {
        const property_ies = depsCount === 1 ? "property" : "properties";
        return (0, codegen_1.str)`must have ${property_ies} ${deps} when property ${property} is present`;
      },
      params: ({ params: { property, depsCount, deps, missingProperty } }) => (0, codegen_1._)`{property: ${property},
    missingProperty: ${missingProperty},
    depsCount: ${depsCount},
    deps: ${deps}}`
      // TODO change to reference
    };
    var def = {
      keyword: "dependencies",
      type: "object",
      schemaType: "object",
      error: exports.error,
      code(cxt) {
        const [propDeps, schDeps] = splitDependencies(cxt);
        validatePropertyDeps(cxt, propDeps);
        validateSchemaDeps(cxt, schDeps);
      }
    };
    function splitDependencies({ schema }) {
      const propertyDeps = {};
      const schemaDeps = {};
      for (const key in schema) {
        if (key === "__proto__")
          continue;
        const deps = Array.isArray(schema[key]) ? propertyDeps : schemaDeps;
        deps[key] = schema[key];
      }
      return [propertyDeps, schemaDeps];
    }
    function validatePropertyDeps(cxt, propertyDeps = cxt.schema) {
      const { gen, data, it } = cxt;
      if (Object.keys(propertyDeps).length === 0)
        return;
      const missing = gen.let("missing");
      for (const prop in propertyDeps) {
        const deps = propertyDeps[prop];
        if (deps.length === 0)
          continue;
        const hasProperty = (0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties);
        cxt.setParams({
          property: prop,
          depsCount: deps.length,
          deps: deps.join(", ")
        });
        if (it.allErrors) {
          gen.if(hasProperty, () => {
            for (const depProp of deps) {
              (0, code_1.checkReportMissingProp)(cxt, depProp);
            }
          });
        } else {
          gen.if((0, codegen_1._)`${hasProperty} && (${(0, code_1.checkMissingProp)(cxt, deps, missing)})`);
          (0, code_1.reportMissingProp)(cxt, missing);
          gen.else();
        }
      }
    }
    exports.validatePropertyDeps = validatePropertyDeps;
    function validateSchemaDeps(cxt, schemaDeps = cxt.schema) {
      const { gen, data, keyword, it } = cxt;
      const valid = gen.name("valid");
      for (const prop in schemaDeps) {
        if ((0, util_1.alwaysValidSchema)(it, schemaDeps[prop]))
          continue;
        gen.if(
          (0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties),
          () => {
            const schCxt = cxt.subschema({ keyword, schemaProp: prop }, valid);
            cxt.mergeValidEvaluated(schCxt, valid);
          },
          () => gen.var(valid, true)
          // TODO var
        );
        cxt.ok(valid);
      }
    }
    exports.validateSchemaDeps = validateSchemaDeps;
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/propertyNames.js
var require_propertyNames = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/propertyNames.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: "property name must be valid",
      params: ({ params }) => (0, codegen_1._)`{propertyName: ${params.propertyName}}`
    };
    var def = {
      keyword: "propertyNames",
      type: "object",
      schemaType: ["object", "boolean"],
      error: error2,
      code(cxt) {
        const { gen, schema, data, it } = cxt;
        if ((0, util_1.alwaysValidSchema)(it, schema))
          return;
        const valid = gen.name("valid");
        gen.forIn("key", data, (key) => {
          cxt.setParams({ propertyName: key });
          cxt.subschema({
            keyword: "propertyNames",
            data: key,
            dataTypes: ["string"],
            propertyName: key,
            compositeRule: true
          }, valid);
          gen.if((0, codegen_1.not)(valid), () => {
            cxt.error(true);
            if (!it.allErrors)
              gen.break();
          });
        });
        cxt.ok(valid);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/additionalProperties.js
var require_additionalProperties = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/additionalProperties.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var code_1 = require_code2();
    var codegen_1 = require_codegen();
    var names_1 = require_names();
    var util_1 = require_util();
    var error2 = {
      message: "must NOT have additional properties",
      params: ({ params }) => (0, codegen_1._)`{additionalProperty: ${params.additionalProperty}}`
    };
    var def = {
      keyword: "additionalProperties",
      type: ["object"],
      schemaType: ["boolean", "object"],
      allowUndefined: true,
      trackErrors: true,
      error: error2,
      code(cxt) {
        const { gen, schema, parentSchema, data, errsCount, it } = cxt;
        if (!errsCount)
          throw new Error("ajv implementation error");
        const { allErrors, opts } = it;
        it.props = true;
        if (opts.removeAdditional !== "all" && (0, util_1.alwaysValidSchema)(it, schema))
          return;
        const props = (0, code_1.allSchemaProperties)(parentSchema.properties);
        const patProps = (0, code_1.allSchemaProperties)(parentSchema.patternProperties);
        checkAdditionalProperties();
        cxt.ok((0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
        function checkAdditionalProperties() {
          gen.forIn("key", data, (key) => {
            if (!props.length && !patProps.length)
              additionalPropertyCode(key);
            else
              gen.if(isAdditional(key), () => additionalPropertyCode(key));
          });
        }
        function isAdditional(key) {
          let definedProp;
          if (props.length > 8) {
            const propsSchema = (0, util_1.schemaRefOrVal)(it, parentSchema.properties, "properties");
            definedProp = (0, code_1.isOwnProperty)(gen, propsSchema, key);
          } else if (props.length) {
            definedProp = (0, codegen_1.or)(...props.map((p) => (0, codegen_1._)`${key} === ${p}`));
          } else {
            definedProp = codegen_1.nil;
          }
          if (patProps.length) {
            definedProp = (0, codegen_1.or)(definedProp, ...patProps.map((p) => (0, codegen_1._)`${(0, code_1.usePattern)(cxt, p)}.test(${key})`));
          }
          return (0, codegen_1.not)(definedProp);
        }
        function deleteAdditional(key) {
          gen.code((0, codegen_1._)`delete ${data}[${key}]`);
        }
        function additionalPropertyCode(key) {
          if (opts.removeAdditional === "all" || opts.removeAdditional && schema === false) {
            deleteAdditional(key);
            return;
          }
          if (schema === false) {
            cxt.setParams({ additionalProperty: key });
            cxt.error();
            if (!allErrors)
              gen.break();
            return;
          }
          if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
            const valid = gen.name("valid");
            if (opts.removeAdditional === "failing") {
              applyAdditionalSchema(key, valid, false);
              gen.if((0, codegen_1.not)(valid), () => {
                cxt.reset();
                deleteAdditional(key);
              });
            } else {
              applyAdditionalSchema(key, valid);
              if (!allErrors)
                gen.if((0, codegen_1.not)(valid), () => gen.break());
            }
          }
        }
        function applyAdditionalSchema(key, valid, errors) {
          const subschema = {
            keyword: "additionalProperties",
            dataProp: key,
            dataPropType: util_1.Type.Str
          };
          if (errors === false) {
            Object.assign(subschema, {
              compositeRule: true,
              createErrors: false,
              allErrors: false
            });
          }
          cxt.subschema(subschema, valid);
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/properties.js
var require_properties = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/properties.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var validate_1 = require_validate();
    var code_1 = require_code2();
    var util_1 = require_util();
    var additionalProperties_1 = require_additionalProperties();
    var def = {
      keyword: "properties",
      type: "object",
      schemaType: "object",
      code(cxt) {
        const { gen, schema, parentSchema, data, it } = cxt;
        if (it.opts.removeAdditional === "all" && parentSchema.additionalProperties === void 0) {
          additionalProperties_1.default.code(new validate_1.KeywordCxt(it, additionalProperties_1.default, "additionalProperties"));
        }
        const allProps = (0, code_1.allSchemaProperties)(schema);
        for (const prop of allProps) {
          it.definedProperties.add(prop);
        }
        if (it.opts.unevaluated && allProps.length && it.props !== true) {
          it.props = util_1.mergeEvaluated.props(gen, (0, util_1.toHash)(allProps), it.props);
        }
        const properties = allProps.filter((p) => !(0, util_1.alwaysValidSchema)(it, schema[p]));
        if (properties.length === 0)
          return;
        const valid = gen.name("valid");
        for (const prop of properties) {
          if (hasDefault(prop)) {
            applyPropertySchema(prop);
          } else {
            gen.if((0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties));
            applyPropertySchema(prop);
            if (!it.allErrors)
              gen.else().var(valid, true);
            gen.endIf();
          }
          cxt.it.definedProperties.add(prop);
          cxt.ok(valid);
        }
        function hasDefault(prop) {
          return it.opts.useDefaults && !it.compositeRule && schema[prop].default !== void 0;
        }
        function applyPropertySchema(prop) {
          cxt.subschema({
            keyword: "properties",
            schemaProp: prop,
            dataProp: prop
          }, valid);
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/patternProperties.js
var require_patternProperties = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/patternProperties.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var code_1 = require_code2();
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var util_2 = require_util();
    var def = {
      keyword: "patternProperties",
      type: "object",
      schemaType: "object",
      code(cxt) {
        const { gen, schema, data, parentSchema, it } = cxt;
        const { opts } = it;
        const patterns = (0, code_1.allSchemaProperties)(schema);
        const alwaysValidPatterns = patterns.filter((p) => (0, util_1.alwaysValidSchema)(it, schema[p]));
        if (patterns.length === 0 || alwaysValidPatterns.length === patterns.length && (!it.opts.unevaluated || it.props === true)) {
          return;
        }
        const checkProperties = opts.strictSchema && !opts.allowMatchingProperties && parentSchema.properties;
        const valid = gen.name("valid");
        if (it.props !== true && !(it.props instanceof codegen_1.Name)) {
          it.props = (0, util_2.evaluatedPropsToName)(gen, it.props);
        }
        const { props } = it;
        validatePatternProperties();
        function validatePatternProperties() {
          for (const pat of patterns) {
            if (checkProperties)
              checkMatchingProperties(pat);
            if (it.allErrors) {
              validateProperties(pat);
            } else {
              gen.var(valid, true);
              validateProperties(pat);
              gen.if(valid);
            }
          }
        }
        function checkMatchingProperties(pat) {
          for (const prop in checkProperties) {
            if (new RegExp(pat).test(prop)) {
              (0, util_1.checkStrictMode)(it, `property ${prop} matches pattern ${pat} (use allowMatchingProperties)`);
            }
          }
        }
        function validateProperties(pat) {
          gen.forIn("key", data, (key) => {
            gen.if((0, codegen_1._)`${(0, code_1.usePattern)(cxt, pat)}.test(${key})`, () => {
              const alwaysValid = alwaysValidPatterns.includes(pat);
              if (!alwaysValid) {
                cxt.subschema({
                  keyword: "patternProperties",
                  schemaProp: pat,
                  dataProp: key,
                  dataPropType: util_2.Type.Str
                }, valid);
              }
              if (it.opts.unevaluated && props !== true) {
                gen.assign((0, codegen_1._)`${props}[${key}]`, true);
              } else if (!alwaysValid && !it.allErrors) {
                gen.if((0, codegen_1.not)(valid), () => gen.break());
              }
            });
          });
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/not.js
var require_not = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/not.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var util_1 = require_util();
    var def = {
      keyword: "not",
      schemaType: ["object", "boolean"],
      trackErrors: true,
      code(cxt) {
        const { gen, schema, it } = cxt;
        if ((0, util_1.alwaysValidSchema)(it, schema)) {
          cxt.fail();
          return;
        }
        const valid = gen.name("valid");
        cxt.subschema({
          keyword: "not",
          compositeRule: true,
          createErrors: false,
          allErrors: false
        }, valid);
        cxt.failResult(valid, () => cxt.reset(), () => cxt.error());
      },
      error: { message: "must NOT be valid" }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/anyOf.js
var require_anyOf = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/anyOf.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var code_1 = require_code2();
    var def = {
      keyword: "anyOf",
      schemaType: "array",
      trackErrors: true,
      code: code_1.validateUnion,
      error: { message: "must match a schema in anyOf" }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/oneOf.js
var require_oneOf = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/oneOf.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: "must match exactly one schema in oneOf",
      params: ({ params }) => (0, codegen_1._)`{passingSchemas: ${params.passing}}`
    };
    var def = {
      keyword: "oneOf",
      schemaType: "array",
      trackErrors: true,
      error: error2,
      code(cxt) {
        const { gen, schema, parentSchema, it } = cxt;
        if (!Array.isArray(schema))
          throw new Error("ajv implementation error");
        if (it.opts.discriminator && parentSchema.discriminator)
          return;
        const schArr = schema;
        const valid = gen.let("valid", false);
        const passing = gen.let("passing", null);
        const schValid = gen.name("_valid");
        cxt.setParams({ passing });
        gen.block(validateOneOf);
        cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
        function validateOneOf() {
          schArr.forEach((sch, i) => {
            let schCxt;
            if ((0, util_1.alwaysValidSchema)(it, sch)) {
              gen.var(schValid, true);
            } else {
              schCxt = cxt.subschema({
                keyword: "oneOf",
                schemaProp: i,
                compositeRule: true
              }, schValid);
            }
            if (i > 0) {
              gen.if((0, codegen_1._)`${schValid} && ${valid}`).assign(valid, false).assign(passing, (0, codegen_1._)`[${passing}, ${i}]`).else();
            }
            gen.if(schValid, () => {
              gen.assign(valid, true);
              gen.assign(passing, i);
              if (schCxt)
                cxt.mergeEvaluated(schCxt, codegen_1.Name);
            });
          });
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/allOf.js
var require_allOf = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/allOf.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var util_1 = require_util();
    var def = {
      keyword: "allOf",
      schemaType: "array",
      code(cxt) {
        const { gen, schema, it } = cxt;
        if (!Array.isArray(schema))
          throw new Error("ajv implementation error");
        const valid = gen.name("valid");
        schema.forEach((sch, i) => {
          if ((0, util_1.alwaysValidSchema)(it, sch))
            return;
          const schCxt = cxt.subschema({ keyword: "allOf", schemaProp: i }, valid);
          cxt.ok(valid);
          cxt.mergeEvaluated(schCxt);
        });
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/if.js
var require_if = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/if.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var util_1 = require_util();
    var error2 = {
      message: ({ params }) => (0, codegen_1.str)`must match "${params.ifClause}" schema`,
      params: ({ params }) => (0, codegen_1._)`{failingKeyword: ${params.ifClause}}`
    };
    var def = {
      keyword: "if",
      schemaType: ["object", "boolean"],
      trackErrors: true,
      error: error2,
      code(cxt) {
        const { gen, parentSchema, it } = cxt;
        if (parentSchema.then === void 0 && parentSchema.else === void 0) {
          (0, util_1.checkStrictMode)(it, '"if" without "then" and "else" is ignored');
        }
        const hasThen = hasSchema(it, "then");
        const hasElse = hasSchema(it, "else");
        if (!hasThen && !hasElse)
          return;
        const valid = gen.let("valid", true);
        const schValid = gen.name("_valid");
        validateIf();
        cxt.reset();
        if (hasThen && hasElse) {
          const ifClause = gen.let("ifClause");
          cxt.setParams({ ifClause });
          gen.if(schValid, validateClause("then", ifClause), validateClause("else", ifClause));
        } else if (hasThen) {
          gen.if(schValid, validateClause("then"));
        } else {
          gen.if((0, codegen_1.not)(schValid), validateClause("else"));
        }
        cxt.pass(valid, () => cxt.error(true));
        function validateIf() {
          const schCxt = cxt.subschema({
            keyword: "if",
            compositeRule: true,
            createErrors: false,
            allErrors: false
          }, schValid);
          cxt.mergeEvaluated(schCxt);
        }
        function validateClause(keyword, ifClause) {
          return () => {
            const schCxt = cxt.subschema({ keyword }, schValid);
            gen.assign(valid, schValid);
            cxt.mergeValidEvaluated(schCxt, valid);
            if (ifClause)
              gen.assign(ifClause, (0, codegen_1._)`${keyword}`);
            else
              cxt.setParams({ ifClause: keyword });
          };
        }
      }
    };
    function hasSchema(it, keyword) {
      const schema = it.schema[keyword];
      return schema !== void 0 && !(0, util_1.alwaysValidSchema)(it, schema);
    }
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/thenElse.js
var require_thenElse = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/thenElse.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var util_1 = require_util();
    var def = {
      keyword: ["then", "else"],
      schemaType: ["object", "boolean"],
      code({ keyword, parentSchema, it }) {
        if (parentSchema.if === void 0)
          (0, util_1.checkStrictMode)(it, `"${keyword}" without "if" is ignored`);
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/applicator/index.js
var require_applicator = __commonJS({
  "node_modules/ajv/dist/vocabularies/applicator/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var additionalItems_1 = require_additionalItems();
    var prefixItems_1 = require_prefixItems();
    var items_1 = require_items();
    var items2020_1 = require_items2020();
    var contains_1 = require_contains();
    var dependencies_1 = require_dependencies();
    var propertyNames_1 = require_propertyNames();
    var additionalProperties_1 = require_additionalProperties();
    var properties_1 = require_properties();
    var patternProperties_1 = require_patternProperties();
    var not_1 = require_not();
    var anyOf_1 = require_anyOf();
    var oneOf_1 = require_oneOf();
    var allOf_1 = require_allOf();
    var if_1 = require_if();
    var thenElse_1 = require_thenElse();
    function getApplicator(draft2020 = false) {
      const applicator = [
        // any
        not_1.default,
        anyOf_1.default,
        oneOf_1.default,
        allOf_1.default,
        if_1.default,
        thenElse_1.default,
        // object
        propertyNames_1.default,
        additionalProperties_1.default,
        dependencies_1.default,
        properties_1.default,
        patternProperties_1.default
      ];
      if (draft2020)
        applicator.push(prefixItems_1.default, items2020_1.default);
      else
        applicator.push(additionalItems_1.default, items_1.default);
      applicator.push(contains_1.default);
      return applicator;
    }
    exports.default = getApplicator;
  }
});

// node_modules/ajv/dist/vocabularies/format/format.js
var require_format = __commonJS({
  "node_modules/ajv/dist/vocabularies/format/format.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var error2 = {
      message: ({ schemaCode }) => (0, codegen_1.str)`must match format "${schemaCode}"`,
      params: ({ schemaCode }) => (0, codegen_1._)`{format: ${schemaCode}}`
    };
    var def = {
      keyword: "format",
      type: ["number", "string"],
      schemaType: "string",
      $data: true,
      error: error2,
      code(cxt, ruleType) {
        const { gen, data, $data, schema, schemaCode, it } = cxt;
        const { opts, errSchemaPath, schemaEnv, self } = it;
        if (!opts.validateFormats)
          return;
        if ($data)
          validate$DataFormat();
        else
          validateFormat();
        function validate$DataFormat() {
          const fmts = gen.scopeValue("formats", {
            ref: self.formats,
            code: opts.code.formats
          });
          const fDef = gen.const("fDef", (0, codegen_1._)`${fmts}[${schemaCode}]`);
          const fType = gen.let("fType");
          const format = gen.let("format");
          gen.if((0, codegen_1._)`typeof ${fDef} == "object" && !(${fDef} instanceof RegExp)`, () => gen.assign(fType, (0, codegen_1._)`${fDef}.type || "string"`).assign(format, (0, codegen_1._)`${fDef}.validate`), () => gen.assign(fType, (0, codegen_1._)`"string"`).assign(format, fDef));
          cxt.fail$data((0, codegen_1.or)(unknownFmt(), invalidFmt()));
          function unknownFmt() {
            if (opts.strictSchema === false)
              return codegen_1.nil;
            return (0, codegen_1._)`${schemaCode} && !${format}`;
          }
          function invalidFmt() {
            const callFormat = schemaEnv.$async ? (0, codegen_1._)`(${fDef}.async ? await ${format}(${data}) : ${format}(${data}))` : (0, codegen_1._)`${format}(${data})`;
            const validData = (0, codegen_1._)`(typeof ${format} == "function" ? ${callFormat} : ${format}.test(${data}))`;
            return (0, codegen_1._)`${format} && ${format} !== true && ${fType} === ${ruleType} && !${validData}`;
          }
        }
        function validateFormat() {
          const formatDef = self.formats[schema];
          if (!formatDef) {
            unknownFormat();
            return;
          }
          if (formatDef === true)
            return;
          const [fmtType, format, fmtRef] = getFormat(formatDef);
          if (fmtType === ruleType)
            cxt.pass(validCondition());
          function unknownFormat() {
            if (opts.strictSchema === false) {
              self.logger.warn(unknownMsg());
              return;
            }
            throw new Error(unknownMsg());
            function unknownMsg() {
              return `unknown format "${schema}" ignored in schema at path "${errSchemaPath}"`;
            }
          }
          function getFormat(fmtDef) {
            const code = fmtDef instanceof RegExp ? (0, codegen_1.regexpCode)(fmtDef) : opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(schema)}` : void 0;
            const fmt = gen.scopeValue("formats", { key: schema, ref: fmtDef, code });
            if (typeof fmtDef == "object" && !(fmtDef instanceof RegExp)) {
              return [fmtDef.type || "string", fmtDef.validate, (0, codegen_1._)`${fmt}.validate`];
            }
            return ["string", fmtDef, fmt];
          }
          function validCondition() {
            if (typeof formatDef == "object" && !(formatDef instanceof RegExp) && formatDef.async) {
              if (!schemaEnv.$async)
                throw new Error("async format in sync schema");
              return (0, codegen_1._)`await ${fmtRef}(${data})`;
            }
            return typeof format == "function" ? (0, codegen_1._)`${fmtRef}(${data})` : (0, codegen_1._)`${fmtRef}.test(${data})`;
          }
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/vocabularies/format/index.js
var require_format2 = __commonJS({
  "node_modules/ajv/dist/vocabularies/format/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var format_1 = require_format();
    var format = [format_1.default];
    exports.default = format;
  }
});

// node_modules/ajv/dist/vocabularies/metadata.js
var require_metadata = __commonJS({
  "node_modules/ajv/dist/vocabularies/metadata.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.contentVocabulary = exports.metadataVocabulary = void 0;
    exports.metadataVocabulary = [
      "title",
      "description",
      "default",
      "deprecated",
      "readOnly",
      "writeOnly",
      "examples"
    ];
    exports.contentVocabulary = [
      "contentMediaType",
      "contentEncoding",
      "contentSchema"
    ];
  }
});

// node_modules/ajv/dist/vocabularies/draft7.js
var require_draft7 = __commonJS({
  "node_modules/ajv/dist/vocabularies/draft7.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var core_1 = require_core2();
    var validation_1 = require_validation();
    var applicator_1 = require_applicator();
    var format_1 = require_format2();
    var metadata_1 = require_metadata();
    var draft7Vocabularies = [
      core_1.default,
      validation_1.default,
      (0, applicator_1.default)(),
      format_1.default,
      metadata_1.metadataVocabulary,
      metadata_1.contentVocabulary
    ];
    exports.default = draft7Vocabularies;
  }
});

// node_modules/ajv/dist/vocabularies/discriminator/types.js
var require_types = __commonJS({
  "node_modules/ajv/dist/vocabularies/discriminator/types.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.DiscrError = void 0;
    var DiscrError;
    (function(DiscrError2) {
      DiscrError2["Tag"] = "tag";
      DiscrError2["Mapping"] = "mapping";
    })(DiscrError || (exports.DiscrError = DiscrError = {}));
  }
});

// node_modules/ajv/dist/vocabularies/discriminator/index.js
var require_discriminator = __commonJS({
  "node_modules/ajv/dist/vocabularies/discriminator/index.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var codegen_1 = require_codegen();
    var types_1 = require_types();
    var compile_1 = require_compile();
    var ref_error_1 = require_ref_error();
    var util_1 = require_util();
    var error2 = {
      message: ({ params: { discrError, tagName } }) => discrError === types_1.DiscrError.Tag ? `tag "${tagName}" must be string` : `value of tag "${tagName}" must be in oneOf`,
      params: ({ params: { discrError, tag, tagName } }) => (0, codegen_1._)`{error: ${discrError}, tag: ${tagName}, tagValue: ${tag}}`
    };
    var def = {
      keyword: "discriminator",
      type: "object",
      schemaType: "object",
      error: error2,
      code(cxt) {
        const { gen, data, schema, parentSchema, it } = cxt;
        const { oneOf } = parentSchema;
        if (!it.opts.discriminator) {
          throw new Error("discriminator: requires discriminator option");
        }
        const tagName = schema.propertyName;
        if (typeof tagName != "string")
          throw new Error("discriminator: requires propertyName");
        if (schema.mapping)
          throw new Error("discriminator: mapping is not supported");
        if (!oneOf)
          throw new Error("discriminator: requires oneOf keyword");
        const valid = gen.let("valid", false);
        const tag = gen.const("tag", (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(tagName)}`);
        gen.if((0, codegen_1._)`typeof ${tag} == "string"`, () => validateMapping(), () => cxt.error(false, { discrError: types_1.DiscrError.Tag, tag, tagName }));
        cxt.ok(valid);
        function validateMapping() {
          const mapping = getMapping();
          gen.if(false);
          for (const tagValue in mapping) {
            gen.elseIf((0, codegen_1._)`${tag} === ${tagValue}`);
            gen.assign(valid, applyTagSchema(mapping[tagValue]));
          }
          gen.else();
          cxt.error(false, { discrError: types_1.DiscrError.Mapping, tag, tagName });
          gen.endIf();
        }
        function applyTagSchema(schemaProp) {
          const _valid = gen.name("valid");
          const schCxt = cxt.subschema({ keyword: "oneOf", schemaProp }, _valid);
          cxt.mergeEvaluated(schCxt, codegen_1.Name);
          return _valid;
        }
        function getMapping() {
          var _a3;
          const oneOfMapping = {};
          const topRequired = hasRequired(parentSchema);
          let tagRequired = true;
          for (let i = 0; i < oneOf.length; i++) {
            let sch = oneOf[i];
            if ((sch === null || sch === void 0 ? void 0 : sch.$ref) && !(0, util_1.schemaHasRulesButRef)(sch, it.self.RULES)) {
              const ref = sch.$ref;
              sch = compile_1.resolveRef.call(it.self, it.schemaEnv.root, it.baseId, ref);
              if (sch instanceof compile_1.SchemaEnv)
                sch = sch.schema;
              if (sch === void 0)
                throw new ref_error_1.default(it.opts.uriResolver, it.baseId, ref);
            }
            const propSch = (_a3 = sch === null || sch === void 0 ? void 0 : sch.properties) === null || _a3 === void 0 ? void 0 : _a3[tagName];
            if (typeof propSch != "object") {
              throw new Error(`discriminator: oneOf subschemas (or referenced schemas) must have "properties/${tagName}"`);
            }
            tagRequired = tagRequired && (topRequired || hasRequired(sch));
            addMappings(propSch, i);
          }
          if (!tagRequired)
            throw new Error(`discriminator: "${tagName}" must be required`);
          return oneOfMapping;
          function hasRequired({ required: required2 }) {
            return Array.isArray(required2) && required2.includes(tagName);
          }
          function addMappings(sch, i) {
            if (sch.const) {
              addMapping(sch.const, i);
            } else if (sch.enum) {
              for (const tagValue of sch.enum) {
                addMapping(tagValue, i);
              }
            } else {
              throw new Error(`discriminator: "properties/${tagName}" must have "const" or "enum"`);
            }
          }
          function addMapping(tagValue, i) {
            if (typeof tagValue != "string" || tagValue in oneOfMapping) {
              throw new Error(`discriminator: "${tagName}" values must be unique strings`);
            }
            oneOfMapping[tagValue] = i;
          }
        }
      }
    };
    exports.default = def;
  }
});

// node_modules/ajv/dist/refs/json-schema-draft-07.json
var require_json_schema_draft_07 = __commonJS({
  "node_modules/ajv/dist/refs/json-schema-draft-07.json"(exports, module) {
    module.exports = {
      $schema: "http://json-schema.org/draft-07/schema#",
      $id: "http://json-schema.org/draft-07/schema#",
      title: "Core schema meta-schema",
      definitions: {
        schemaArray: {
          type: "array",
          minItems: 1,
          items: { $ref: "#" }
        },
        nonNegativeInteger: {
          type: "integer",
          minimum: 0
        },
        nonNegativeIntegerDefault0: {
          allOf: [{ $ref: "#/definitions/nonNegativeInteger" }, { default: 0 }]
        },
        simpleTypes: {
          enum: ["array", "boolean", "integer", "null", "number", "object", "string"]
        },
        stringArray: {
          type: "array",
          items: { type: "string" },
          uniqueItems: true,
          default: []
        }
      },
      type: ["object", "boolean"],
      properties: {
        $id: {
          type: "string",
          format: "uri-reference"
        },
        $schema: {
          type: "string",
          format: "uri"
        },
        $ref: {
          type: "string",
          format: "uri-reference"
        },
        $comment: {
          type: "string"
        },
        title: {
          type: "string"
        },
        description: {
          type: "string"
        },
        default: true,
        readOnly: {
          type: "boolean",
          default: false
        },
        examples: {
          type: "array",
          items: true
        },
        multipleOf: {
          type: "number",
          exclusiveMinimum: 0
        },
        maximum: {
          type: "number"
        },
        exclusiveMaximum: {
          type: "number"
        },
        minimum: {
          type: "number"
        },
        exclusiveMinimum: {
          type: "number"
        },
        maxLength: { $ref: "#/definitions/nonNegativeInteger" },
        minLength: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
        pattern: {
          type: "string",
          format: "regex"
        },
        additionalItems: { $ref: "#" },
        items: {
          anyOf: [{ $ref: "#" }, { $ref: "#/definitions/schemaArray" }],
          default: true
        },
        maxItems: { $ref: "#/definitions/nonNegativeInteger" },
        minItems: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
        uniqueItems: {
          type: "boolean",
          default: false
        },
        contains: { $ref: "#" },
        maxProperties: { $ref: "#/definitions/nonNegativeInteger" },
        minProperties: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
        required: { $ref: "#/definitions/stringArray" },
        additionalProperties: { $ref: "#" },
        definitions: {
          type: "object",
          additionalProperties: { $ref: "#" },
          default: {}
        },
        properties: {
          type: "object",
          additionalProperties: { $ref: "#" },
          default: {}
        },
        patternProperties: {
          type: "object",
          additionalProperties: { $ref: "#" },
          propertyNames: { format: "regex" },
          default: {}
        },
        dependencies: {
          type: "object",
          additionalProperties: {
            anyOf: [{ $ref: "#" }, { $ref: "#/definitions/stringArray" }]
          }
        },
        propertyNames: { $ref: "#" },
        const: true,
        enum: {
          type: "array",
          items: true,
          minItems: 1,
          uniqueItems: true
        },
        type: {
          anyOf: [
            { $ref: "#/definitions/simpleTypes" },
            {
              type: "array",
              items: { $ref: "#/definitions/simpleTypes" },
              minItems: 1,
              uniqueItems: true
            }
          ]
        },
        format: { type: "string" },
        contentMediaType: { type: "string" },
        contentEncoding: { type: "string" },
        if: { $ref: "#" },
        then: { $ref: "#" },
        else: { $ref: "#" },
        allOf: { $ref: "#/definitions/schemaArray" },
        anyOf: { $ref: "#/definitions/schemaArray" },
        oneOf: { $ref: "#/definitions/schemaArray" },
        not: { $ref: "#" }
      },
      default: true
    };
  }
});

// node_modules/ajv/dist/ajv.js
var require_ajv = __commonJS({
  "node_modules/ajv/dist/ajv.js"(exports, module) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.MissingRefError = exports.ValidationError = exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = exports.Ajv = void 0;
    var core_1 = require_core();
    var draft7_1 = require_draft7();
    var discriminator_1 = require_discriminator();
    var draft7MetaSchema = require_json_schema_draft_07();
    var META_SUPPORT_DATA = ["/properties"];
    var META_SCHEMA_ID = "http://json-schema.org/draft-07/schema";
    var Ajv2 = class extends core_1.default {
      _addVocabularies() {
        super._addVocabularies();
        draft7_1.default.forEach((v) => this.addVocabulary(v));
        if (this.opts.discriminator)
          this.addKeyword(discriminator_1.default);
      }
      _addDefaultMetaSchema() {
        super._addDefaultMetaSchema();
        if (!this.opts.meta)
          return;
        const metaSchema = this.opts.$data ? this.$dataMetaSchema(draft7MetaSchema, META_SUPPORT_DATA) : draft7MetaSchema;
        this.addMetaSchema(metaSchema, META_SCHEMA_ID, false);
        this.refs["http://json-schema.org/schema"] = META_SCHEMA_ID;
      }
      defaultMeta() {
        return this.opts.defaultMeta = super.defaultMeta() || (this.getSchema(META_SCHEMA_ID) ? META_SCHEMA_ID : void 0);
      }
    };
    exports.Ajv = Ajv2;
    module.exports = exports = Ajv2;
    module.exports.Ajv = Ajv2;
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.default = Ajv2;
    var validate_1 = require_validate();
    Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
      return validate_1.KeywordCxt;
    } });
    var codegen_1 = require_codegen();
    Object.defineProperty(exports, "_", { enumerable: true, get: function() {
      return codegen_1._;
    } });
    Object.defineProperty(exports, "str", { enumerable: true, get: function() {
      return codegen_1.str;
    } });
    Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
      return codegen_1.stringify;
    } });
    Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
      return codegen_1.nil;
    } });
    Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
      return codegen_1.Name;
    } });
    Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
      return codegen_1.CodeGen;
    } });
    var validation_error_1 = require_validation_error();
    Object.defineProperty(exports, "ValidationError", { enumerable: true, get: function() {
      return validation_error_1.default;
    } });
    var ref_error_1 = require_ref_error();
    Object.defineProperty(exports, "MissingRefError", { enumerable: true, get: function() {
      return ref_error_1.default;
    } });
  }
});

// node_modules/ajv-formats/dist/formats.js
var require_formats = __commonJS({
  "node_modules/ajv-formats/dist/formats.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.formatNames = exports.fastFormats = exports.fullFormats = void 0;
    function fmtDef(validate, compare) {
      return { validate, compare };
    }
    exports.fullFormats = {
      // date: http://tools.ietf.org/html/rfc3339#section-5.6
      date: fmtDef(date3, compareDate),
      // date-time: http://tools.ietf.org/html/rfc3339#section-5.6
      time: fmtDef(getTime(true), compareTime),
      "date-time": fmtDef(getDateTime(true), compareDateTime),
      "iso-time": fmtDef(getTime(), compareIsoTime),
      "iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
      // duration: https://tools.ietf.org/html/rfc3339#appendix-A
      duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
      uri,
      "uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
      // uri-template: https://tools.ietf.org/html/rfc6570
      "uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
      // For the source: https://gist.github.com/dperini/729294
      // For test cases: https://mathiasbynens.be/demo/url-regex
      url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
      email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
      hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
      // optimized https://www.safaribooksonline.com/library/view/regular-expressions-cookbook/9780596802837/ch07s16.html
      ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
      ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
      regex,
      // uuid: http://tools.ietf.org/html/rfc4122
      uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
      // JSON-pointer: https://tools.ietf.org/html/rfc6901
      // uri fragment: https://tools.ietf.org/html/rfc3986#appendix-A
      "json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
      "json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
      // relative JSON-pointer: http://tools.ietf.org/html/draft-luff-relative-json-pointer-00
      "relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
      // the following formats are used by the openapi specification: https://spec.openapis.org/oas/v3.0.0#data-types
      // byte: https://github.com/miguelmota/is-base64
      byte,
      // signed 32 bit integer
      int32: { type: "number", validate: validateInt32 },
      // signed 64 bit integer
      int64: { type: "number", validate: validateInt64 },
      // C-type float
      float: { type: "number", validate: validateNumber },
      // C-type double
      double: { type: "number", validate: validateNumber },
      // hint to the UI to hide input strings
      password: true,
      // unchecked string payload
      binary: true
    };
    exports.fastFormats = {
      ...exports.fullFormats,
      date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
      time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
      "date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
      "iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
      "iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
      // uri: https://github.com/mafintosh/is-my-json-valid/blob/master/formats.js
      uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
      "uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
      // email (sources from jsen validator):
      // http://stackoverflow.com/questions/201323/using-a-regular-expression-to-validate-an-email-address#answer-8829363
      // http://www.w3.org/TR/html5/forms.html#valid-e-mail-address (search for 'wilful violation')
      email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
    };
    exports.formatNames = Object.keys(exports.fullFormats);
    function isLeapYear(year) {
      return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    }
    var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
    var DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    function date3(str) {
      const matches = DATE.exec(str);
      if (!matches)
        return false;
      const year = +matches[1];
      const month = +matches[2];
      const day = +matches[3];
      return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
    }
    function compareDate(d1, d2) {
      if (!(d1 && d2))
        return void 0;
      if (d1 > d2)
        return 1;
      if (d1 < d2)
        return -1;
      return 0;
    }
    var TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
    function getTime(strictTimeZone) {
      return function time3(str) {
        const matches = TIME.exec(str);
        if (!matches)
          return false;
        const hr = +matches[1];
        const min = +matches[2];
        const sec = +matches[3];
        const tz = matches[4];
        const tzSign = matches[5] === "-" ? -1 : 1;
        const tzH = +(matches[6] || 0);
        const tzM = +(matches[7] || 0);
        if (tzH > 23 || tzM > 59 || strictTimeZone && !tz)
          return false;
        if (hr <= 23 && min <= 59 && sec < 60)
          return true;
        const utcMin = min - tzM * tzSign;
        const utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
        return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
      };
    }
    function compareTime(s1, s2) {
      if (!(s1 && s2))
        return void 0;
      const t1 = (/* @__PURE__ */ new Date("2020-01-01T" + s1)).valueOf();
      const t2 = (/* @__PURE__ */ new Date("2020-01-01T" + s2)).valueOf();
      if (!(t1 && t2))
        return void 0;
      return t1 - t2;
    }
    function compareIsoTime(t1, t2) {
      if (!(t1 && t2))
        return void 0;
      const a1 = TIME.exec(t1);
      const a2 = TIME.exec(t2);
      if (!(a1 && a2))
        return void 0;
      t1 = a1[1] + a1[2] + a1[3];
      t2 = a2[1] + a2[2] + a2[3];
      if (t1 > t2)
        return 1;
      if (t1 < t2)
        return -1;
      return 0;
    }
    var DATE_TIME_SEPARATOR = /t|\s/i;
    function getDateTime(strictTimeZone) {
      const time3 = getTime(strictTimeZone);
      return function date_time(str) {
        const dateTime = str.split(DATE_TIME_SEPARATOR);
        return dateTime.length === 2 && date3(dateTime[0]) && time3(dateTime[1]);
      };
    }
    function compareDateTime(dt1, dt2) {
      if (!(dt1 && dt2))
        return void 0;
      const d1 = new Date(dt1).valueOf();
      const d2 = new Date(dt2).valueOf();
      if (!(d1 && d2))
        return void 0;
      return d1 - d2;
    }
    function compareIsoDateTime(dt1, dt2) {
      if (!(dt1 && dt2))
        return void 0;
      const [d1, t1] = dt1.split(DATE_TIME_SEPARATOR);
      const [d2, t2] = dt2.split(DATE_TIME_SEPARATOR);
      const res = compareDate(d1, d2);
      if (res === void 0)
        return void 0;
      return res || compareTime(t1, t2);
    }
    var NOT_URI_FRAGMENT = /\/|:/;
    var URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
    function uri(str) {
      return NOT_URI_FRAGMENT.test(str) && URI.test(str);
    }
    var BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
    function byte(str) {
      BYTE.lastIndex = 0;
      return BYTE.test(str);
    }
    var MIN_INT32 = -(2 ** 31);
    var MAX_INT32 = 2 ** 31 - 1;
    function validateInt32(value) {
      return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
    }
    function validateInt64(value) {
      return Number.isInteger(value);
    }
    function validateNumber() {
      return true;
    }
    var Z_ANCHOR = /[^\\]\\Z/;
    function regex(str) {
      if (Z_ANCHOR.test(str))
        return false;
      try {
        new RegExp(str);
        return true;
      } catch (e) {
        return false;
      }
    }
  }
});

// node_modules/ajv-formats/dist/limit.js
var require_limit = __commonJS({
  "node_modules/ajv-formats/dist/limit.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.formatLimitDefinition = void 0;
    var ajv_1 = require_ajv();
    var codegen_1 = require_codegen();
    var ops = codegen_1.operators;
    var KWDs = {
      formatMaximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
      formatMinimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
      formatExclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
      formatExclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
    };
    var error2 = {
      message: ({ keyword, schemaCode }) => (0, codegen_1.str)`should be ${KWDs[keyword].okStr} ${schemaCode}`,
      params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
    };
    exports.formatLimitDefinition = {
      keyword: Object.keys(KWDs),
      type: "string",
      schemaType: "string",
      $data: true,
      error: error2,
      code(cxt) {
        const { gen, data, schemaCode, keyword, it } = cxt;
        const { opts, self } = it;
        if (!opts.validateFormats)
          return;
        const fCxt = new ajv_1.KeywordCxt(it, self.RULES.all.format.definition, "format");
        if (fCxt.$data)
          validate$DataFormat();
        else
          validateFormat();
        function validate$DataFormat() {
          const fmts = gen.scopeValue("formats", {
            ref: self.formats,
            code: opts.code.formats
          });
          const fmt = gen.const("fmt", (0, codegen_1._)`${fmts}[${fCxt.schemaCode}]`);
          cxt.fail$data((0, codegen_1.or)((0, codegen_1._)`typeof ${fmt} != "object"`, (0, codegen_1._)`${fmt} instanceof RegExp`, (0, codegen_1._)`typeof ${fmt}.compare != "function"`, compareCode(fmt)));
        }
        function validateFormat() {
          const format = fCxt.schema;
          const fmtDef = self.formats[format];
          if (!fmtDef || fmtDef === true)
            return;
          if (typeof fmtDef != "object" || fmtDef instanceof RegExp || typeof fmtDef.compare != "function") {
            throw new Error(`"${keyword}": format "${format}" does not define "compare" function`);
          }
          const fmt = gen.scopeValue("formats", {
            key: format,
            ref: fmtDef,
            code: opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(format)}` : void 0
          });
          cxt.fail$data(compareCode(fmt));
        }
        function compareCode(fmt) {
          return (0, codegen_1._)`${fmt}.compare(${data}, ${schemaCode}) ${KWDs[keyword].fail} 0`;
        }
      },
      dependencies: ["format"]
    };
    var formatLimitPlugin = (ajv) => {
      ajv.addKeyword(exports.formatLimitDefinition);
      return ajv;
    };
    exports.default = formatLimitPlugin;
  }
});

// node_modules/ajv-formats/dist/index.js
var require_dist = __commonJS({
  "node_modules/ajv-formats/dist/index.js"(exports, module) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    var formats_1 = require_formats();
    var limit_1 = require_limit();
    var codegen_1 = require_codegen();
    var fullName = new codegen_1.Name("fullFormats");
    var fastName = new codegen_1.Name("fastFormats");
    var formatsPlugin = (ajv, opts = { keywords: true }) => {
      if (Array.isArray(opts)) {
        addFormats(ajv, opts, formats_1.fullFormats, fullName);
        return ajv;
      }
      const [formats, exportName] = opts.mode === "fast" ? [formats_1.fastFormats, fastName] : [formats_1.fullFormats, fullName];
      const list = opts.formats || formats_1.formatNames;
      addFormats(ajv, list, formats, exportName);
      if (opts.keywords)
        (0, limit_1.default)(ajv);
      return ajv;
    };
    formatsPlugin.get = (name, mode = "full") => {
      const formats = mode === "fast" ? formats_1.fastFormats : formats_1.fullFormats;
      const f = formats[name];
      if (!f)
        throw new Error(`Unknown format "${name}"`);
      return f;
    };
    function addFormats(ajv, list, fs, exportName) {
      var _a3;
      var _b;
      (_a3 = (_b = ajv.opts.code).formats) !== null && _a3 !== void 0 ? _a3 : _b.formats = (0, codegen_1._)`require("ajv-formats/dist/formats").${exportName}`;
      for (const f of list)
        ajv.addFormat(f, fs[f]);
    }
    module.exports = exports = formatsPlugin;
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.default = formatsPlugin;
  }
});

// src/server.ts
import { homedir } from "node:os";
import { resolve as resolve10 } from "node:path";
import { fileURLToPath } from "node:url";

// node_modules/zod/v4/core/core.js
var _a;
// @__NO_SIDE_EFFECTS__
function $constructor(name, initializer3, params) {
  function init(inst, def) {
    if (!inst._zod) {
      Object.defineProperty(inst, "_zod", {
        value: {
          def,
          constr: _,
          traits: /* @__PURE__ */ new Set()
        },
        enumerable: false
      });
    }
    if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer3(inst, def);
    const proto = _.prototype;
    const keys = Object.keys(proto);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!(k in inst)) {
        inst[k] = proto[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a3;
    const inst = params?.Parent ? new Definition() : this;
    init(inst, def);
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $ZodAsyncError = class extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
};
var $ZodEncodeError = class extends Error {
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
};
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}

// node_modules/zod/v4/core/util.js
var util_exports = {};
__export(util_exports, {
  BIGINT_FORMAT_RANGES: () => BIGINT_FORMAT_RANGES,
  Class: () => Class,
  NUMBER_FORMAT_RANGES: () => NUMBER_FORMAT_RANGES,
  aborted: () => aborted,
  allowsEval: () => allowsEval,
  assert: () => assert,
  assertEqual: () => assertEqual,
  assertIs: () => assertIs,
  assertNever: () => assertNever,
  assertNotEqual: () => assertNotEqual,
  assignProp: () => assignProp,
  base64ToUint8Array: () => base64ToUint8Array,
  base64urlToUint8Array: () => base64urlToUint8Array,
  cached: () => cached,
  captureStackTrace: () => captureStackTrace,
  cleanEnum: () => cleanEnum,
  cleanRegex: () => cleanRegex,
  clone: () => clone,
  cloneDef: () => cloneDef,
  createTransparentProxy: () => createTransparentProxy,
  defineLazy: () => defineLazy,
  esc: () => esc,
  escapeRegex: () => escapeRegex,
  explicitlyAborted: () => explicitlyAborted,
  extend: () => extend,
  finalizeIssue: () => finalizeIssue,
  floatSafeRemainder: () => floatSafeRemainder,
  getElementAtPath: () => getElementAtPath,
  getEnumValues: () => getEnumValues,
  getLengthableOrigin: () => getLengthableOrigin,
  getParsedType: () => getParsedType,
  getSizableOrigin: () => getSizableOrigin,
  hexToUint8Array: () => hexToUint8Array,
  isObject: () => isObject,
  isPlainObject: () => isPlainObject,
  issue: () => issue,
  joinValues: () => joinValues,
  jsonStringifyReplacer: () => jsonStringifyReplacer,
  merge: () => merge,
  mergeDefs: () => mergeDefs,
  normalizeParams: () => normalizeParams,
  nullish: () => nullish,
  numKeys: () => numKeys,
  objectClone: () => objectClone,
  omit: () => omit,
  optionalKeys: () => optionalKeys,
  parsedType: () => parsedType,
  partial: () => partial,
  pick: () => pick,
  prefixIssues: () => prefixIssues,
  primitiveTypes: () => primitiveTypes,
  promiseAllObject: () => promiseAllObject,
  propertyKeyTypes: () => propertyKeyTypes,
  randomString: () => randomString,
  required: () => required,
  safeExtend: () => safeExtend,
  shallowClone: () => shallowClone,
  slugify: () => slugify,
  stringifyPrimitive: () => stringifyPrimitive,
  uint8ArrayToBase64: () => uint8ArrayToBase64,
  uint8ArrayToBase64url: () => uint8ArrayToBase64url,
  uint8ArrayToHex: () => uint8ArrayToHex,
  unwrapMessage: () => unwrapMessage
});
function assertEqual(val) {
  return val;
}
function assertNotEqual(val) {
  return val;
}
function assertIs(_arg) {
}
function assertNever(_x) {
  throw new Error("Unexpected value in exhaustive check");
}
function assert(_) {
}
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function joinValues(array2, separator = "|") {
  return array2.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
function nullish(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
  const ratio = val / step;
  const roundedRatio = Math.round(ratio);
  const tolerance = Number.EPSILON * Math.max(Math.abs(ratio), 1);
  if (Math.abs(ratio - roundedRatio) < tolerance)
    return 0;
  return ratio - roundedRatio;
}
var EVALUATING = /* @__PURE__ */ Symbol("evaluating");
function defineLazy(object3, key, getter) {
  let value = void 0;
  Object.defineProperty(object3, key, {
    get() {
      if (value === EVALUATING) {
        return void 0;
      }
      if (value === void 0) {
        value = EVALUATING;
        value = getter();
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object3, key, {
        value: v
        // configurable: true,
      });
    },
    configurable: true
  });
}
function objectClone(obj) {
  return Object.create(Object.getPrototypeOf(obj), Object.getOwnPropertyDescriptors(obj));
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
function cloneDef(schema) {
  return mergeDefs(schema._zod.def);
}
function getElementAtPath(obj, path) {
  if (!path)
    return obj;
  return path.reduce((acc, key) => acc?.[key], obj);
}
function promiseAllObject(promisesObj) {
  const keys = Object.keys(promisesObj);
  const promises = keys.map((key) => promisesObj[key]);
  return Promise.all(promises).then((results) => {
    const resolvedObj = {};
    for (let i = 0; i < keys.length; i++) {
      resolvedObj[keys[i]] = results[i];
    }
    return resolvedObj;
  });
}
function randomString(length = 10) {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let str = "";
  for (let i = 0; i < length; i++) {
    str += chars[Math.floor(Math.random() * chars.length)];
  }
  return str;
}
function esc(str) {
  return JSON.stringify(str);
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = /* @__PURE__ */ cached(() => {
  if (globalConfig.jitless) {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === void 0)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  if (o instanceof Map)
    return new Map(o);
  if (o instanceof Set)
    return new Set(o);
  return o;
}
function numKeys(data) {
  let keyCount = 0;
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      keyCount++;
    }
  }
  return keyCount;
}
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return "undefined";
    case "string":
      return "string";
    case "number":
      return Number.isNaN(data) ? "nan" : "number";
    case "boolean":
      return "boolean";
    case "function":
      return "function";
    case "bigint":
      return "bigint";
    case "symbol":
      return "symbol";
    case "object":
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return "promise";
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return "map";
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return "set";
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return "date";
      }
      if (typeof File !== "undefined" && data instanceof File) {
        return "file";
      }
      return "object";
    default:
      throw new Error(`Unknown data type: ${t}`);
  }
};
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
var primitiveTypes = /* @__PURE__ */ new Set([
  "string",
  "number",
  "bigint",
  "boolean",
  "symbol",
  "undefined"
]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function createTransparentProxy(getter) {
  let target;
  return new Proxy({}, {
    get(_, prop, receiver) {
      target ?? (target = getter());
      return Reflect.get(target, prop, receiver);
    },
    set(_, prop, value, receiver) {
      target ?? (target = getter());
      return Reflect.set(target, prop, value, receiver);
    },
    has(_, prop) {
      target ?? (target = getter());
      return Reflect.has(target, prop);
    },
    deleteProperty(_, prop) {
      target ?? (target = getter());
      return Reflect.deleteProperty(target, prop);
    },
    ownKeys(_) {
      target ?? (target = getter());
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(_, prop) {
      target ?? (target = getter());
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
    defineProperty(_, prop, descriptor) {
      target ?? (target = getter());
      return Reflect.defineProperty(target, prop, descriptor);
    }
  });
}
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
var BIGINT_FORMAT_RANGES = {
  int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
  uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".pick() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = {};
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        newShape[key] = currDef.shape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function omit(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".omit() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = { ...schema._zod.def.shape };
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        delete newShape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = schema._zod.def.shape;
    for (const key in shape) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function safeExtend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to safeExtend: expected a plain object");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function merge(a, b) {
  if (a._zod.def.checks?.length) {
    throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
  }
  const def = mergeDefs(a._zod.def, {
    get shape() {
      const _shape = { ...a._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: b._zod.def.checks ?? []
  });
  return clone(a, def);
}
function partial(Class2, schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".partial() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in oldShape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = Class2 ? new Class2({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      } else {
        for (const key in oldShape) {
          shape[key] = Class2 ? new Class2({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    },
    checks: []
  });
  return clone(schema, def);
}
function required(Class2, schema, mask) {
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in shape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = new Class2({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      } else {
        for (const key in oldShape) {
          shape[key] = new Class2({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    }
  });
  return clone(schema, def);
}
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue === false) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a3;
    (_a3 = iss).path ?? (_a3.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config2) {
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
  const { inst: _inst, continue: _continue, input: _input, ...rest } = iss;
  rest.path ?? (rest.path = []);
  rest.message = message;
  if (ctx?.reportInput) {
    rest.input = _input;
  }
  return rest;
}
function getSizableOrigin(input) {
  if (input instanceof Set)
    return "set";
  if (input instanceof Map)
    return "map";
  if (input instanceof File)
    return "file";
  return "unknown";
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function parsedType(data) {
  const t = typeof data;
  switch (t) {
    case "number": {
      return Number.isNaN(data) ? "nan" : "number";
    }
    case "object": {
      if (data === null) {
        return "null";
      }
      if (Array.isArray(data)) {
        return "array";
      }
      const obj = data;
      if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) {
        return obj.constructor.name;
      }
    }
  }
  return t;
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
function cleanEnum(obj) {
  return Object.entries(obj).filter(([k, _]) => {
    return Number.isNaN(Number.parseInt(k, 10));
  }).map((el) => el[1]);
}
function base64ToUint8Array(base642) {
  const binaryString = atob(base642);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
function uint8ArrayToBase64(bytes) {
  let binaryString = "";
  for (let i = 0; i < bytes.length; i++) {
    binaryString += String.fromCharCode(bytes[i]);
  }
  return btoa(binaryString);
}
function base64urlToUint8Array(base64url2) {
  const base642 = base64url2.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - base642.length % 4) % 4);
  return base64ToUint8Array(base642 + padding);
}
function uint8ArrayToBase64url(bytes) {
  return uint8ArrayToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function hexToUint8Array(hex) {
  const cleanHex = hex.replace(/^0x/, "");
  if (cleanHex.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(cleanHex.slice(i, i + 2), 16);
  }
  return bytes;
}
function uint8ArrayToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var Class = class {
  constructor(..._args) {
  }
};

// node_modules/zod/v4/core/errors.js
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  inst.message = JSON.stringify(def, jsonStringifyReplacer, 2);
  Object.defineProperty(inst, "toString", {
    value: () => inst.message,
    enumerable: false
  });
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error2, mapper = (issue2) => issue2.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error2.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error2, mapper = (issue2) => issue2.message) {
  const fieldErrors = { _errors: [] };
  const processError = (error3, path = []) => {
    for (const issue2 of error3.issues) {
      if (issue2.code === "invalid_union" && issue2.errors.length) {
        issue2.errors.map((issues) => processError({ issues }, [...path, ...issue2.path]));
      } else if (issue2.code === "invalid_key") {
        processError({ issues: issue2.issues }, [...path, ...issue2.path]);
      } else if (issue2.code === "invalid_element") {
        processError({ issues: issue2.issues }, [...path, ...issue2.path]);
      } else {
        const fullpath = [...path, ...issue2.path];
        if (fullpath.length === 0) {
          fieldErrors._errors.push(mapper(issue2));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < fullpath.length) {
            const el = fullpath[i];
            const terminal = i === fullpath.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue2));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    }
  };
  processError(error2);
  return fieldErrors;
}

// node_modules/zod/v4/core/parse.js
var _parse = (_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result2 = schema._zod.run({ value, issues: [] }, ctx);
  if (result2 instanceof Promise) {
    throw new $ZodAsyncError();
  }
  if (result2.issues.length) {
    const e = new (_params?.Err ?? _Err)(result2.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, _params?.callee);
    throw e;
  }
  return result2.value;
};
var _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result2 = schema._zod.run({ value, issues: [] }, ctx);
  if (result2 instanceof Promise)
    result2 = await result2;
  if (result2.issues.length) {
    const e = new (params?.Err ?? _Err)(result2.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, params?.callee);
    throw e;
  }
  return result2.value;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result2 = schema._zod.run({ value, issues: [] }, ctx);
  if (result2 instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result2.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result2.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result2.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result2 = schema._zod.run({ value, issues: [] }, ctx);
  if (result2 instanceof Promise)
    result2 = await result2;
  return result2.issues.length ? {
    success: false,
    error: new _Err(result2.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result2.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
var _encode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parse(_Err)(schema, value, ctx);
};
var _decode = (_Err) => (schema, value, _ctx) => {
  return _parse(_Err)(schema, value, _ctx);
};
var _encodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parseAsync(_Err)(schema, value, ctx);
};
var _decodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _parseAsync(_Err)(schema, value, _ctx);
};
var _safeEncode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
};
var _safeDecode = (_Err) => (schema, value, _ctx) => {
  return _safeParse(_Err)(schema, value, _ctx);
};
var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
};
var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _safeParseAsync(_Err)(schema, value, _ctx);
};

// node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][0-9a-z]{6,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version2) => {
  if (!version2)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var httpProtocol = /^https?$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const time3 = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
  const timeRegex = `${time3}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var string = (params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
};
var integer = /^-?\d+$/;
var number = /^-?\d+(?:\.\d+)?$/;
var boolean = /^(?:true|false)$/i;
var _null = /^null$/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a3;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a3 = inst._zod).onattach ?? (_a3.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    var _a3;
    (_a3 = inst2._zod.bag).multipleOf ?? (_a3.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst2._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst2._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a3, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a3 = inst._zod).check ?? (_a3.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {
    });
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// node_modules/zod/v4/core/doc.js
var Doc = class {
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split("\n").filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join("\n"));
  }
};

// node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 4,
  patch: 3
};

// node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a3;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks2, ctx) => {
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary2) => {
            return handleCanaryResult(canary2, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result2 = inst._zod.parse(payload, ctx);
      if (result2 instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result2.then((result3) => runChecks(result3, checks, ctx));
      }
      return runChecks(result2, checks, ctx);
    };
  }
  defineLazy(inst, "~standard", () => ({
    validate: (value) => {
      try {
        const r = safeParse(inst, value);
        return r.success ? { value: r.data } : { issues: r.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
      }
    },
    vendor: "zod",
    version: 1
  }));
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === void 0)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      if (!def.normalize && def.protocol?.source === httpProtocol.source) {
        if (!/^https?:\/\//i.test(trimmed)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid URL format",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
      }
      const url = new URL(trimmed);
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.normalize) {
        payload.value = url.href;
      } else {
        payload.value = trimmed;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv4`;
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv6`;
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const parts = payload.value.split("/");
    try {
      if (parts.length !== 2)
        throw new Error();
      const [address, prefix] = parts;
      if (!prefix)
        throw new Error();
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error();
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error();
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (/\s/.test(data))
    return false;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64";
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base642 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base642.padEnd(Math.ceil(base642.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64url";
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodNull = /* @__PURE__ */ $constructor("$ZodNull", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = _null;
  inst._zod.values = /* @__PURE__ */ new Set([null]);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (input === null)
      return payload;
    payload.issues.push({
      expected: "null",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result2, final, index) {
  if (result2.issues.length) {
    final.issues.push(...prefixIssues(index, result2.issues));
  }
  final.value[index] = result2.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      const result2 = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result2 instanceof Promise) {
        proms.push(result2.then((result3) => handleArrayResult(result3, payload, i)));
      } else {
        handleArrayResult(result2, payload, i);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handlePropertyResult(result2, final, key, input, isOptionalIn, isOptionalOut) {
  const isPresent = key in input;
  if (result2.issues.length) {
    if (isOptionalIn && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key, result2.issues));
  }
  if (!isPresent && !isOptionalIn) {
    if (!result2.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key]
      });
    }
    return;
  }
  if (result2.value === void 0) {
    if (isPresent) {
      final.value[key] = void 0;
    }
  } else {
    final.value[key] = result2.value;
  }
}
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  for (const k of keys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    keys,
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const isOptionalIn = _catchall.optin === "optional";
  const isOptionalOut = _catchall.optout === "optional";
  for (const key in input) {
    if (key === "__proto__")
      continue;
    if (keySet.has(key))
      continue;
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    const r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, isOptionalIn, isOptionalOut)));
    } else {
      handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  if (!desc?.get) {
    const sh = def.shape;
    Object.defineProperty(def, "shape", {
      get: () => {
        const newSh = { ...sh };
        Object.defineProperty(def, "shape", {
          value: newSh
        });
        return newSh;
      }
    });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = /* @__PURE__ */ new Set());
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = {};
    const proms = [];
    const shape = value.shape;
    for (const key of value.keys) {
      const el = shape[key];
      const isOptionalIn = el._zod.optin === "optional";
      const isOptionalOut = el._zod.optout === "optional";
      const r = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, isOptionalIn, isOptionalOut)));
      } else {
        handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
  };
});
var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
  $ZodObject.init(inst, def);
  const superParse = inst._zod.parse;
  const _normalized = cached(() => normalizeDef(def));
  const generateFastpass = (shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = (key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    };
    doc.write(`const input = payload.value;`);
    const ids = /* @__PURE__ */ Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {};`);
    for (const key of normalized.keys) {
      const id = ids[key];
      const k = esc(key);
      const schema = shape[key];
      const isOptionalIn = schema?._zod?.optin === "optional";
      const isOptionalOut = schema?._zod?.optout === "optional";
      doc.write(`const ${id} = ${parseStr(key)};`);
      if (isOptionalIn && isOptionalOut) {
        doc.write(`
        if (${id}.issues.length) {
          if (${k} in input) {
            payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
              ...iss,
              path: iss.path ? [${k}, ...iss.path] : [${k}]
            })));
          }
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      } else if (!isOptionalIn) {
        doc.write(`
        const ${id}_present = ${k} in input;
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
        }

        if (${id}_present) {
          if (${id}.value === undefined) {
            newResult[${k}] = undefined;
          } else {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
      } else {
        doc.write(`
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
      if (!catchall)
        return payload;
      return handleCatchall([], input, payload, ctx, value, inst);
    }
    return superParse(payload, ctx);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result2 of results) {
    if (result2.issues.length === 0) {
      final.value = result2.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result2) => result2.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o) => o._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o) => o._zod.pattern)) {
      const patterns = def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result2 = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result2 instanceof Promise) {
        results.push(result2);
        async = true;
      } else {
        if (result2.issues.length === 0)
          return result2;
        results.push(result2);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
var $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  def.inclusive = false;
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazy(inst._zod, "propValues", () => {
    const propValues = {};
    for (const option of def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
      for (const [k, v] of Object.entries(pv)) {
        if (!propValues[k])
          propValues[k] = /* @__PURE__ */ new Set();
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    return propValues;
  });
  const disc = cached(() => {
    const opts = def.options;
    const map = /* @__PURE__ */ new Map();
    for (const o of opts) {
      const values = o._zod.propValues?.[def.discriminator];
      if (!values || values.size === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(o)}"`);
      for (const v of values) {
        if (map.has(v)) {
          throw new Error(`Duplicate discriminator value "${String(v)}"`);
        }
        map.set(v, o);
      }
    }
    return map;
  });
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const opt = disc.value.get(input?.[def.discriminator]);
    if (opt) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback || ctx.direction === "backward") {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      discriminator: def.discriminator,
      options: Array.from(disc.value.keys()),
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left2, right2]) => {
        return handleIntersectionResults(payload, left2, right2);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result2, left, right) {
  const unrecKeys = /* @__PURE__ */ new Map();
  let unrecIssue;
  for (const iss of left.issues) {
    if (iss.code === "unrecognized_keys") {
      unrecIssue ?? (unrecIssue = iss);
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).l = true;
      }
    } else {
      result2.issues.push(iss);
    }
  }
  for (const iss of right.issues) {
    if (iss.code === "unrecognized_keys") {
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).r = true;
      }
    } else {
      result2.issues.push(iss);
    }
  }
  const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length && unrecIssue) {
    result2.issues.push({ ...unrecIssue, keys: bothKeys });
  }
  if (aborted(result2))
    return result2;
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result2.value = merged.data;
  return result2;
}
var $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    const values = def.keyType._zod.values;
    if (values) {
      payload.value = {};
      const recordKeys = /* @__PURE__ */ new Set();
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          recordKeys.add(typeof key === "number" ? key.toString() : key);
          const keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
          if (keyResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (keyResult.issues.length) {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
            continue;
          }
          const outKey = keyResult.value;
          const result2 = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result2 instanceof Promise) {
            proms.push(result2.then((result3) => {
              if (result3.issues.length) {
                payload.issues.push(...prefixIssues(key, result3.issues));
              }
              payload.value[outKey] = result3.value;
            }));
          } else {
            if (result2.issues.length) {
              payload.issues.push(...prefixIssues(key, result2.issues));
            }
            payload.value[outKey] = result2.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!recordKeys.has(key)) {
          unrecognized = unrecognized ?? [];
          unrecognized.push(key);
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized
        });
      }
    } else {
      payload.value = {};
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        if (!Object.prototype.propertyIsEnumerable.call(input, key))
          continue;
        let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        const checkNumericKey = typeof key === "string" && number.test(key) && keyResult.issues.length;
        if (checkNumericKey) {
          const retryResult = def.keyType._zod.run({ value: Number(key), issues: [] }, ctx);
          if (retryResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (retryResult.issues.length === 0) {
            keyResult = retryResult;
          }
        }
        if (keyResult.issues.length) {
          if (def.mode === "loose") {
            payload.value[key] = input[key];
          } else {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
          }
          continue;
        }
        const result2 = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result2 instanceof Promise) {
          proms.push(result2.then((result3) => {
            if (result3.issues.length) {
              payload.issues.push(...prefixIssues(key, result3.issues));
            }
            payload.value[keyResult.value] = result3.value;
          }));
        } else {
          if (result2.issues.length) {
            payload.issues.push(...prefixIssues(key, result2.issues));
          }
          payload.value[keyResult.value] = result2.value;
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  if (def.values.length === 0) {
    throw new Error("Cannot create literal schema with no valid values");
  }
  const values = new Set(def.values);
  inst._zod.values = values;
  inst._zod.pattern = new RegExp(`^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output2) => {
        payload.value = output2;
        payload.fallback = true;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError();
    }
    payload.value = _out;
    payload.fallback = true;
    return payload;
  };
});
function handleOptionalResult(result2, input) {
  if (input === void 0 && (result2.issues.length || result2.fallback)) {
    return { issues: [], value: void 0 };
  }
  return result2;
}
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, void 0]) : void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      const input = payload.value;
      const result2 = def.innerType._zod.run(payload, ctx);
      if (result2 instanceof Promise)
        return result2.then((r) => handleOptionalResult(r, input));
      return handleOptionalResult(result2, input);
    }
    if (payload.value === void 0) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "pattern", () => def.innerType._zod.pattern);
  inst._zod.parse = (payload, ctx) => {
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result2 = def.innerType._zod.run(payload, ctx);
    if (result2 instanceof Promise) {
      return result2.then((result3) => handleDefaultResult(result3, def));
    }
    return handleDefaultResult(result2, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === void 0) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    const result2 = def.innerType._zod.run(payload, ctx);
    if (result2 instanceof Promise) {
      return result2.then((result3) => handleNonOptionalResult(result3, inst));
    }
    return handleNonOptionalResult(result2, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === void 0) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result2 = def.innerType._zod.run(payload, ctx);
    if (result2 instanceof Promise) {
      return result2.then((result3) => {
        payload.value = result3.value;
        if (result3.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result3.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
          payload.fallback = true;
        }
        return payload;
      });
    }
    payload.value = result2.value;
    if (result2.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result2.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
      payload.fallback = true;
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right2) => handlePipeResult(right2, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left2) => handlePipeResult(left2, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.length) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues, fallback: left.fallback }, ctx);
}
var $ZodPreprocess = /* @__PURE__ */ $constructor("$ZodPreprocess", (inst, def) => {
  $ZodPipe.init(inst, def);
});
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType?._zod?.optin);
  defineLazy(inst._zod, "optout", () => def.innerType?._zod?.optout);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result2 = def.innerType._zod.run(payload, ctx);
    if (result2 instanceof Promise) {
      return result2.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result2);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r2) => handleRefineResult(r2, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result2, payload, input, inst) {
  if (!result2) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}

// node_modules/zod/v4/locales/en.js
var error = () => {
  const Sizable = {
    string: { unit: "characters", verb: "to have" },
    file: { unit: "bytes", verb: "to have" },
    array: { unit: "items", verb: "to have" },
    set: { unit: "items", verb: "to have" },
    map: { unit: "entries", verb: "to have" }
  };
  function getSizing(origin) {
    return Sizable[origin] ?? null;
  }
  const FormatDictionary = {
    regex: "input",
    email: "email address",
    url: "URL",
    emoji: "emoji",
    uuid: "UUID",
    uuidv4: "UUIDv4",
    uuidv6: "UUIDv6",
    nanoid: "nanoid",
    guid: "GUID",
    cuid: "cuid",
    cuid2: "cuid2",
    ulid: "ULID",
    xid: "XID",
    ksuid: "KSUID",
    datetime: "ISO datetime",
    date: "ISO date",
    time: "ISO time",
    duration: "ISO duration",
    ipv4: "IPv4 address",
    ipv6: "IPv6 address",
    mac: "MAC address",
    cidrv4: "IPv4 range",
    cidrv6: "IPv6 range",
    base64: "base64-encoded string",
    base64url: "base64url-encoded string",
    json_string: "JSON string",
    e164: "E.164 number",
    jwt: "JWT",
    template_literal: "input"
  };
  const TypeDictionary = {
    // Compatibility: "nan" -> "NaN" for display
    nan: "NaN"
    // All other type names omitted - they fall back to raw values via ?? operator
  };
  return (issue2) => {
    switch (issue2.code) {
      case "invalid_type": {
        const expected = TypeDictionary[issue2.expected] ?? issue2.expected;
        const receivedType = parsedType(issue2.input);
        const received = TypeDictionary[receivedType] ?? receivedType;
        return `Invalid input: expected ${expected}, received ${received}`;
      }
      case "invalid_value":
        if (issue2.values.length === 1)
          return `Invalid input: expected ${stringifyPrimitive(issue2.values[0])}`;
        return `Invalid option: expected one of ${joinValues(issue2.values, "|")}`;
      case "too_big": {
        const adj = issue2.inclusive ? "<=" : "<";
        const sizing = getSizing(issue2.origin);
        if (sizing)
          return `Too big: expected ${issue2.origin ?? "value"} to have ${adj}${issue2.maximum.toString()} ${sizing.unit ?? "elements"}`;
        return `Too big: expected ${issue2.origin ?? "value"} to be ${adj}${issue2.maximum.toString()}`;
      }
      case "too_small": {
        const adj = issue2.inclusive ? ">=" : ">";
        const sizing = getSizing(issue2.origin);
        if (sizing) {
          return `Too small: expected ${issue2.origin} to have ${adj}${issue2.minimum.toString()} ${sizing.unit}`;
        }
        return `Too small: expected ${issue2.origin} to be ${adj}${issue2.minimum.toString()}`;
      }
      case "invalid_format": {
        const _issue = issue2;
        if (_issue.format === "starts_with") {
          return `Invalid string: must start with "${_issue.prefix}"`;
        }
        if (_issue.format === "ends_with")
          return `Invalid string: must end with "${_issue.suffix}"`;
        if (_issue.format === "includes")
          return `Invalid string: must include "${_issue.includes}"`;
        if (_issue.format === "regex")
          return `Invalid string: must match pattern ${_issue.pattern}`;
        return `Invalid ${FormatDictionary[_issue.format] ?? issue2.format}`;
      }
      case "not_multiple_of":
        return `Invalid number: must be a multiple of ${issue2.divisor}`;
      case "unrecognized_keys":
        return `Unrecognized key${issue2.keys.length > 1 ? "s" : ""}: ${joinValues(issue2.keys, ", ")}`;
      case "invalid_key":
        return `Invalid key in ${issue2.origin}`;
      case "invalid_union":
        if (issue2.options && Array.isArray(issue2.options) && issue2.options.length > 0) {
          const opts = issue2.options.map((o) => `'${o}'`).join(" | ");
          return `Invalid discriminator value. Expected ${opts}`;
        }
        return "Invalid input";
      case "invalid_element":
        return `Invalid value in ${issue2.origin}`;
      default:
        return `Invalid input`;
    }
  };
};
function en_default() {
  return {
    localeError: error()
  };
}

// node_modules/zod/v4/core/registries.js
var _a2;
var $ZodRegistry = class {
  constructor() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
  }
  add(schema, ..._meta) {
    const meta2 = _meta[0];
    this._map.set(schema, meta2);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.set(meta2.id, schema);
    }
    return this;
  }
  clear() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
    return this;
  }
  remove(schema) {
    const meta2 = this._map.get(schema);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.delete(meta2.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : void 0;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
};
function registry() {
  return new $ZodRegistry();
}
(_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;

// node_modules/zod/v4/core/api.js
// @__NO_SIDE_EFFECTS__
function _string(Class2, params) {
  return new Class2({
    type: "string",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _email(Class2, params) {
  return new Class2({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _guid(Class2, params) {
  return new Class2({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _url(Class2, params) {
  return new Class2({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _emoji2(Class2, params) {
  return new Class2({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class2, params) {
  return new Class2({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _xid(Class2, params) {
  return new Class2({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _base64(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _e164(Class2, params) {
  return new Class2({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class2, params) {
  return new Class2({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class2, params) {
  return new Class2({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class2, params) {
  return new Class2({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _number(Class2, params) {
  return new Class2({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _int(Class2, params) {
  return new Class2({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class2, params) {
  return new Class2({
    type: "boolean",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _null2(Class2, params) {
  return new Class2({
    type: "null",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class2) {
  return new Class2({
    type: "unknown"
  });
}
// @__NO_SIDE_EFFECTS__
function _never(Class2, params) {
  return new Class2({
    type: "never",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
  return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
  return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
  return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class2, element, params) {
  return new Class2({
    type: "array",
    element,
    // get element() {
    //   return element;
    // },
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _custom(Class2, fn, _params) {
  const norm = normalizeParams(_params);
  norm.abort ?? (norm.abort = true);
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...norm
  });
  return schema;
}
// @__NO_SIDE_EFFECTS__
function _refine(Class2, fn, _params) {
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
  const ch = /* @__PURE__ */ _check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  }, params);
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
  const ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  ch._zod.check = fn;
  return ch;
}

// node_modules/zod/v4/core/to-json-schema.js
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {
    }),
    io: params?.io ?? "output",
    counter: 0,
    seen: /* @__PURE__ */ new Map(),
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    external: params?.external ?? void 0
  };
}
function process2(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a3;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result2 = { schema: {}, count: 1, cycle: void 0, path: _params.path };
  ctx.seen.set(schema, result2);
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result2.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result2.schema, params);
    } else {
      const _json = result2.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result2.ref)
        result2.ref = parent;
      process2(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta2 = ctx.metadataRegistry.get(schema);
  if (meta2)
    Object.assign(result2.schema, meta2);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result2.schema.examples;
    delete result2.schema.default;
  }
  if (ctx.io === "input" && "_prefault" in result2.schema)
    (_a3 = result2.schema).default ?? (_a3.default = result2.schema._prefault);
  delete result2.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const idToSchema = /* @__PURE__ */ new Map();
  for (const entry of ctx.seen.entries()) {
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      const existing = idToSchema.get(id);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id, entry[0]);
    }
  }
  const makeURI = (entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id2) => id2);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id;
      return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}` };
    }
    if (entry[1] === root) {
      return { ref: "#" };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + defId };
  };
  const extractToDef = (entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema2 = seen.schema;
    for (const key in schema2) {
      delete schema2[key];
    }
    schema2.$ref = ref;
  };
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
        continue;
      }
    }
  }
}
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = (zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema2 = seen.def ?? seen.schema;
    const _cached = { ...schema2 };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema2.allOf = schema2.allOf ?? [];
        schema2.allOf.push(refSchema);
      } else {
        Object.assign(schema2, refSchema);
      }
      Object.assign(schema2, _cached);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached)) {
            delete schema2[key];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(refSeen.def[key])) {
            delete schema2[key];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema2.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key in schema2) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(parentSeen.def[key])) {
              delete schema2[key];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema2,
      path: seen.path ?? []
    });
  };
  for (const entry of [...ctx.seen.entries()].reverse()) {
    flattenRef(entry[0]);
  }
  const result2 = {};
  if (ctx.target === "draft-2020-12") {
    result2.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result2.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result2.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {
  } else {
  }
  if (ctx.external?.uri) {
    const id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw new Error("Schema is missing an `id` property");
    result2.$id = ctx.external.uri(id);
  }
  Object.assign(result2, root.def ?? root.schema);
  const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== void 0 && result2.id === rootMetaId)
    delete result2.id;
  const defs = ctx.external?.defs ?? {};
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (seen.def && seen.defId) {
      if (seen.def.id === seen.defId)
        delete seen.def.id;
      defs[seen.defId] = seen.def;
    }
  }
  if (ctx.external) {
  } else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result2.$defs = defs;
      } else {
        result2.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result2));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return true;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key in def.shape) {
      if (isTransforming(def.shape[key], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item of def.items) {
      if (isTransforming(item, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
  const ctx = initializeContext({ ...params, processors });
  process2(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  process2(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};

// node_modules/zod/v4/core/json-schema-processors.js
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
  // do not set
};
var stringProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time") {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const regexes = [...patterns];
    if (regexes.length === 1)
      json.pattern = regexes[0].source;
    else if (regexes.length > 1) {
      json.allOf = [
        ...regexes.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
};
var numberProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
  if (typeof format === "string" && format.includes("int"))
    json.type = "integer";
  else
    json.type = "number";
  const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
  const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
  const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin) {
    if (legacy) {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  } else if (typeof minimum === "number") {
    json.minimum = minimum;
  }
  if (exMax) {
    if (legacy) {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  } else if (typeof maximum === "number") {
    json.maximum = maximum;
  }
  if (typeof multipleOf === "number")
    json.multipleOf = multipleOf;
};
var booleanProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
};
var nullProcessor = (_schema, ctx, json, _params) => {
  if (ctx.target === "openapi-3.0") {
    json.type = "string";
    json.nullable = true;
    json.enum = [null];
  } else {
    json.type = "null";
  }
};
var neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
};
var unknownProcessor = (_schema, _ctx, _json, _params) => {
};
var enumProcessor = (schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
};
var literalProcessor = (schema, ctx, json, _params) => {
  const def = schema._zod.def;
  const vals = [];
  for (const val of def.values) {
    if (val === void 0) {
      if (ctx.unrepresentable === "throw") {
        throw new Error("Literal `undefined` cannot be represented in JSON Schema");
      } else {
      }
    } else if (typeof val === "bigint") {
      if (ctx.unrepresentable === "throw") {
        throw new Error("BigInt literals cannot be represented in JSON Schema");
      } else {
        vals.push(Number(val));
      }
    } else {
      vals.push(val);
    }
  }
  if (vals.length === 0) {
  } else if (vals.length === 1) {
    const val = vals[0];
    json.type = val === null ? "null" : typeof val;
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.enum = [val];
    } else {
      json.const = val;
    }
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
};
var customProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Custom types cannot be represented in JSON Schema");
  }
};
var transformProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Transforms cannot be represented in JSON Schema");
  }
};
var arrayProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = process2(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
};
var objectProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  json.properties = {};
  const shape = def.shape;
  for (const key in shape) {
    json.properties[key] = process2(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    });
  }
  const allKeys = new Set(Object.keys(shape));
  const requiredKeys = new Set([...allKeys].filter((key) => {
    const v = def.shape[key]._zod;
    if (ctx.io === "input") {
      return v.optin === void 0;
    } else {
      return v.optout === void 0;
    }
  }));
  if (requiredKeys.size > 0) {
    json.required = Array.from(requiredKeys);
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = process2(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
};
var unionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options = def.options.map((x, i) => process2(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive) {
    json.oneOf = options;
  } else {
    json.anyOf = options;
  }
};
var intersectionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a = process2(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = process2(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
  const allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
};
var recordProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  const keyType = def.keyType;
  const keyBag = keyType._zod.bag;
  const patterns = keyBag?.patterns;
  if (def.mode === "loose" && patterns && patterns.size > 0) {
    const valueSchema = process2(def.valueType, ctx, {
      ...params,
      path: [...params.path, "patternProperties", "*"]
    });
    json.patternProperties = {};
    for (const pattern of patterns) {
      json.patternProperties[pattern.source] = valueSchema;
    }
  } else {
    if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
      json.propertyNames = process2(def.keyType, ctx, {
        ...params,
        path: [...params.path, "propertyNames"]
      });
    }
    json.additionalProperties = process2(def.valueType, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
  const keyValues = keyType._zod.values;
  if (keyValues) {
    const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
    if (validKeyValues.length > 0) {
      json.required = validKeyValues;
    }
  }
};
var nullableProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var defaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.default = JSON.parse(JSON.stringify(def.defaultValue));
};
var prefaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io === "input")
    json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
};
var catchProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(void 0);
  } catch {
    throw new Error("Dynamic catch values are not supported in JSON Schema");
  }
  json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const inIsTransform = def.in._zod.traits.has("$ZodTransform");
  const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  process2(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
};
var optionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-compat.js
function isZ4Schema(s) {
  const schema = s;
  return !!schema._zod;
}
function safeParse2(schema, data) {
  if (isZ4Schema(schema)) {
    const result3 = safeParse(schema, data);
    return result3;
  }
  const v3Schema = schema;
  const result2 = v3Schema.safeParse(data);
  return result2;
}
function getObjectShape(schema) {
  if (!schema)
    return void 0;
  let rawShape;
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    rawShape = v4Schema._zod?.def?.shape;
  } else {
    const v3Schema = schema;
    rawShape = v3Schema.shape;
  }
  if (!rawShape)
    return void 0;
  if (typeof rawShape === "function") {
    try {
      return rawShape();
    } catch {
      return void 0;
    }
  }
  return rawShape;
}
function getLiteralValue(schema) {
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    const def2 = v4Schema._zod?.def;
    if (def2) {
      if (def2.value !== void 0)
        return def2.value;
      if (Array.isArray(def2.values) && def2.values.length > 0) {
        return def2.values[0];
      }
    }
  }
  const v3Schema = schema;
  const def = v3Schema._def;
  if (def) {
    if (def.value !== void 0)
      return def.value;
    if (Array.isArray(def.values) && def.values.length > 0) {
      return def.values[0];
    }
  }
  const directValue = schema.value;
  if (directValue !== void 0)
    return directValue;
  return void 0;
}

// node_modules/zod/v4/classic/iso.js
var iso_exports = {};
__export(iso_exports, {
  ZodISODate: () => ZodISODate,
  ZodISODateTime: () => ZodISODateTime,
  ZodISODuration: () => ZodISODuration,
  ZodISOTime: () => ZodISOTime,
  date: () => date2,
  datetime: () => datetime2,
  duration: () => duration2,
  time: () => time2
});
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}

// node_modules/zod/v4/classic/errors.js
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: (mapper) => formatError(inst, mapper)
      // enumerable: false,
    },
    flatten: {
      value: (mapper) => flattenError(inst, mapper)
      // enumerable: false,
    },
    addIssue: {
      value: (issue2) => {
        inst.issues.push(issue2);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
      // enumerable: false,
    },
    addIssues: {
      value: (issues2) => {
        inst.issues.push(...issues2);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
      // enumerable: false,
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
      // enumerable: false,
    }
  });
};
var ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, {
  Parent: Error
});

// node_modules/zod/v4/classic/parse.js
var parse2 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse3 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync2 = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode2 = /* @__PURE__ */ _encode(ZodRealError);
var decode2 = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync2 = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync2 = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode2 = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode2 = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync2 = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync2 = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

// node_modules/zod/v4/classic/schemas.js
var _installedGroups = /* @__PURE__ */ new WeakMap();
function _installLazyMethods(inst, group, methods) {
  const proto = Object.getPrototypeOf(inst);
  let installed = _installedGroups.get(proto);
  if (!installed) {
    installed = /* @__PURE__ */ new Set();
    _installedGroups.set(proto, installed);
  }
  if (installed.has(group))
    return;
  installed.add(group);
  for (const key in methods) {
    const fn = methods[key];
    Object.defineProperty(proto, key, {
      configurable: true,
      enumerable: false,
      get() {
        const bound = fn.bind(this);
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: bound
        });
        return bound;
      },
      set(v) {
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: v
        });
      }
    });
  }
}
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  Object.assign(inst["~standard"], {
    jsonSchema: {
      input: createStandardJSONSchemaMethod(inst, "input"),
      output: createStandardJSONSchemaMethod(inst, "output")
    }
  });
  inst.toJSONSchema = createToJSONSchemaMethod(inst, {});
  inst.def = def;
  inst.type = def.type;
  Object.defineProperty(inst, "_def", { value: def });
  inst.parse = (data, params) => parse2(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse3(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync2(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.encode = (data, params) => encode2(inst, data, params);
  inst.decode = (data, params) => decode2(inst, data, params);
  inst.encodeAsync = async (data, params) => encodeAsync2(inst, data, params);
  inst.decodeAsync = async (data, params) => decodeAsync2(inst, data, params);
  inst.safeEncode = (data, params) => safeEncode2(inst, data, params);
  inst.safeDecode = (data, params) => safeDecode2(inst, data, params);
  inst.safeEncodeAsync = async (data, params) => safeEncodeAsync2(inst, data, params);
  inst.safeDecodeAsync = async (data, params) => safeDecodeAsync2(inst, data, params);
  _installLazyMethods(inst, "ZodType", {
    check(...chks) {
      const def2 = this.def;
      return this.clone(util_exports.mergeDefs(def2, {
        checks: [
          ...def2.checks ?? [],
          ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }), { parent: true });
    },
    with(...chks) {
      return this.check(...chks);
    },
    clone(def2, params) {
      return clone(this, def2, params);
    },
    brand() {
      return this;
    },
    register(reg, meta2) {
      reg.add(this, meta2);
      return this;
    },
    refine(check, params) {
      return this.check(refine(check, params));
    },
    superRefine(refinement, params) {
      return this.check(superRefine(refinement, params));
    },
    overwrite(fn) {
      return this.check(_overwrite(fn));
    },
    optional() {
      return optional(this);
    },
    exactOptional() {
      return exactOptional(this);
    },
    nullable() {
      return nullable(this);
    },
    nullish() {
      return optional(nullable(this));
    },
    nonoptional(params) {
      return nonoptional(this, params);
    },
    array() {
      return array(this);
    },
    or(arg) {
      return union([this, arg]);
    },
    and(arg) {
      return intersection(this, arg);
    },
    transform(tx) {
      return pipe(this, transform(tx));
    },
    default(d) {
      return _default(this, d);
    },
    prefault(d) {
      return prefault(this, d);
    },
    catch(params) {
      return _catch(this, params);
    },
    pipe(target) {
      return pipe(this, target);
    },
    readonly() {
      return readonly(this);
    },
    describe(description) {
      const cl = this.clone();
      globalRegistry.add(cl, { description });
      return cl;
    },
    meta(...args) {
      if (args.length === 0)
        return globalRegistry.get(this);
      const cl = this.clone();
      globalRegistry.add(cl, args[0]);
      return cl;
    },
    isOptional() {
      return this.safeParse(void 0).success;
    },
    isNullable() {
      return this.safeParse(null).success;
    },
    apply(fn) {
      return fn(this);
    }
  });
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  _installLazyMethods(inst, "_ZodString", {
    regex(...args) {
      return this.check(_regex(...args));
    },
    includes(...args) {
      return this.check(_includes(...args));
    },
    startsWith(...args) {
      return this.check(_startsWith(...args));
    },
    endsWith(...args) {
      return this.check(_endsWith(...args));
    },
    min(...args) {
      return this.check(_minLength(...args));
    },
    max(...args) {
      return this.check(_maxLength(...args));
    },
    length(...args) {
      return this.check(_length(...args));
    },
    nonempty(...args) {
      return this.check(_minLength(1, ...args));
    },
    lowercase(params) {
      return this.check(_lowercase(params));
    },
    uppercase(params) {
      return this.check(_uppercase(params));
    },
    trim() {
      return this.check(_trim());
    },
    normalize(...args) {
      return this.check(_normalize(...args));
    },
    toLowerCase() {
      return this.check(_toLowerCase());
    },
    toUpperCase() {
      return this.check(_toUpperCase());
    },
    slugify() {
      return this.check(_slugify());
    }
  });
});
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string2(params) {
  return _string(ZodString, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
  _installLazyMethods(inst, "ZodNumber", {
    gt(value, params) {
      return this.check(_gt(value, params));
    },
    gte(value, params) {
      return this.check(_gte(value, params));
    },
    min(value, params) {
      return this.check(_gte(value, params));
    },
    lt(value, params) {
      return this.check(_lt(value, params));
    },
    lte(value, params) {
      return this.check(_lte(value, params));
    },
    max(value, params) {
      return this.check(_lte(value, params));
    },
    int(params) {
      return this.check(int(params));
    },
    safe(params) {
      return this.check(int(params));
    },
    positive(params) {
      return this.check(_gt(0, params));
    },
    nonnegative(params) {
      return this.check(_gte(0, params));
    },
    negative(params) {
      return this.check(_lt(0, params));
    },
    nonpositive(params) {
      return this.check(_lte(0, params));
    },
    multipleOf(value, params) {
      return this.check(_multipleOf(value, params));
    },
    step(value, params) {
      return this.check(_multipleOf(value, params));
    },
    finite() {
      return this;
    }
  });
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean2(params) {
  return _boolean(ZodBoolean, params);
}
var ZodNull = /* @__PURE__ */ $constructor("ZodNull", (inst, def) => {
  $ZodNull.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullProcessor(inst, ctx, json, params);
});
function _null3(params) {
  return _null2(ZodNull, params);
}
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
});
function unknown() {
  return _unknown(ZodUnknown);
}
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
  return _never(ZodNever, params);
}
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
  inst.element = def.element;
  _installLazyMethods(inst, "ZodArray", {
    min(n, params) {
      return this.check(_minLength(n, params));
    },
    nonempty(params) {
      return this.check(_minLength(1, params));
    },
    max(n, params) {
      return this.check(_maxLength(n, params));
    },
    length(n, params) {
      return this.check(_length(n, params));
    },
    unwrap() {
      return this.element;
    }
  });
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObjectJIT.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
  util_exports.defineLazy(inst, "shape", () => {
    return def.shape;
  });
  _installLazyMethods(inst, "ZodObject", {
    keyof() {
      return _enum(Object.keys(this._zod.def.shape));
    },
    catchall(catchall) {
      return this.clone({ ...this._zod.def, catchall });
    },
    passthrough() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    loose() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    strict() {
      return this.clone({ ...this._zod.def, catchall: never() });
    },
    strip() {
      return this.clone({ ...this._zod.def, catchall: void 0 });
    },
    extend(incoming) {
      return util_exports.extend(this, incoming);
    },
    safeExtend(incoming) {
      return util_exports.safeExtend(this, incoming);
    },
    merge(other) {
      return util_exports.merge(this, other);
    },
    pick(mask) {
      return util_exports.pick(this, mask);
    },
    omit(mask) {
      return util_exports.omit(this, mask);
    },
    partial(...args) {
      return util_exports.partial(ZodOptional, this, args[0]);
    },
    required(...args) {
      return util_exports.required(ZodNonOptional, this, args[0]);
    }
  });
});
function object2(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...util_exports.normalizeParams(params)
  };
  return new ZodObject(def);
}
function looseObject(shape, params) {
  return new ZodObject({
    type: "object",
    shape,
    catchall: unknown(),
    ...util_exports.normalizeParams(params)
  });
}
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion({
    type: "union",
    options,
    ...util_exports.normalizeParams(params)
  });
}
var ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
  ZodUnion.init(inst, def);
  $ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion({
    type: "union",
    options,
    discriminator,
    ...util_exports.normalizeParams(params)
  });
}
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
var ZodRecord = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
  inst.keyType = def.keyType;
  inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
  if (!valueType || !valueType._zod) {
    return new ZodRecord({
      type: "record",
      keyType: string2(),
      valueType: keyType,
      ...util_exports.normalizeParams(valueType)
    });
  }
  return new ZodRecord({
    type: "record",
    keyType,
    valueType,
    ...util_exports.normalizeParams(params)
  });
}
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...util_exports.normalizeParams(params)
  });
}
var ZodLiteral = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...util_exports.normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
  inst._zod.parse = (payload, _ctx) => {
    if (_ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(util_exports.issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        payload.issues.push(util_exports.issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output2) => {
        payload.value = output2;
        payload.fallback = true;
        return payload;
      });
    }
    payload.value = output;
    payload.fallback = true;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
  $ZodExactOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...util_exports.normalizeParams(params)
  });
}
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
    // ...util.normalizeParams(params),
  });
}
var ZodPreprocess = /* @__PURE__ */ $constructor("ZodPreprocess", (inst, def) => {
  ZodPipe.init(inst, def);
  $ZodPreprocess.init(inst, def);
});
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function custom(fn, _params) {
  return _custom(ZodCustom, fn ?? (() => true), _params);
}
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
  return _superRefine(fn, params);
}
function preprocess(fn, schema) {
  return new ZodPreprocess({
    type: "pipe",
    in: transform(fn),
    out: schema
  });
}

// node_modules/zod/v4/classic/external.js
config(en_default());

// node_modules/@modelcontextprotocol/sdk/dist/esm/types.js
var LATEST_PROTOCOL_VERSION = "2025-11-25";
var SUPPORTED_PROTOCOL_VERSIONS = [LATEST_PROTOCOL_VERSION, "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"];
var RELATED_TASK_META_KEY = "io.modelcontextprotocol/related-task";
var JSONRPC_VERSION = "2.0";
var AssertObjectSchema = custom((v) => v !== null && (typeof v === "object" || typeof v === "function"));
var ProgressTokenSchema = union([string2(), number2().int()]);
var CursorSchema = string2();
var TaskCreationParamsSchema = looseObject({
  /**
   * Requested duration in milliseconds to retain task from creation.
   */
  ttl: number2().optional(),
  /**
   * Time in milliseconds to wait between task status requests.
   */
  pollInterval: number2().optional()
});
var TaskMetadataSchema = object2({
  ttl: number2().optional()
});
var RelatedTaskMetadataSchema = object2({
  taskId: string2()
});
var RequestMetaSchema = looseObject({
  /**
   * If specified, the caller is requesting out-of-band progress notifications for this request (as represented by notifications/progress). The value of this parameter is an opaque token that will be attached to any subsequent notifications. The receiver is not obligated to provide these notifications.
   */
  progressToken: ProgressTokenSchema.optional(),
  /**
   * If specified, this request is related to the provided task.
   */
  [RELATED_TASK_META_KEY]: RelatedTaskMetadataSchema.optional()
});
var BaseRequestParamsSchema = object2({
  /**
   * See [General fields: `_meta`](/specification/draft/basic/index#meta) for notes on `_meta` usage.
   */
  _meta: RequestMetaSchema.optional()
});
var TaskAugmentedRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * If specified, the caller is requesting task-augmented execution for this request.
   * The request will return a CreateTaskResult immediately, and the actual result can be
   * retrieved later via tasks/result.
   *
   * Task augmentation is subject to capability negotiation - receivers MUST declare support
   * for task augmentation of specific request types in their capabilities.
   */
  task: TaskMetadataSchema.optional()
});
var isTaskAugmentedRequestParams = (value) => TaskAugmentedRequestParamsSchema.safeParse(value).success;
var RequestSchema = object2({
  method: string2(),
  params: BaseRequestParamsSchema.loose().optional()
});
var NotificationsParamsSchema = object2({
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: RequestMetaSchema.optional()
});
var NotificationSchema = object2({
  method: string2(),
  params: NotificationsParamsSchema.loose().optional()
});
var ResultSchema = looseObject({
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: RequestMetaSchema.optional()
});
var RequestIdSchema = union([string2(), number2().int()]);
var JSONRPCRequestSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  ...RequestSchema.shape
}).strict();
var isJSONRPCRequest = (value) => JSONRPCRequestSchema.safeParse(value).success;
var JSONRPCNotificationSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  ...NotificationSchema.shape
}).strict();
var isJSONRPCNotification = (value) => JSONRPCNotificationSchema.safeParse(value).success;
var JSONRPCResultResponseSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  result: ResultSchema
}).strict();
var isJSONRPCResultResponse = (value) => JSONRPCResultResponseSchema.safeParse(value).success;
var ErrorCode;
(function(ErrorCode2) {
  ErrorCode2[ErrorCode2["ConnectionClosed"] = -32e3] = "ConnectionClosed";
  ErrorCode2[ErrorCode2["RequestTimeout"] = -32001] = "RequestTimeout";
  ErrorCode2[ErrorCode2["ParseError"] = -32700] = "ParseError";
  ErrorCode2[ErrorCode2["InvalidRequest"] = -32600] = "InvalidRequest";
  ErrorCode2[ErrorCode2["MethodNotFound"] = -32601] = "MethodNotFound";
  ErrorCode2[ErrorCode2["InvalidParams"] = -32602] = "InvalidParams";
  ErrorCode2[ErrorCode2["InternalError"] = -32603] = "InternalError";
  ErrorCode2[ErrorCode2["UrlElicitationRequired"] = -32042] = "UrlElicitationRequired";
})(ErrorCode || (ErrorCode = {}));
var JSONRPCErrorResponseSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema.optional(),
  error: object2({
    /**
     * The error type that occurred.
     */
    code: number2().int(),
    /**
     * A short description of the error. The message SHOULD be limited to a concise single sentence.
     */
    message: string2(),
    /**
     * Additional information about the error. The value of this member is defined by the sender (e.g. detailed error information, nested errors etc.).
     */
    data: unknown().optional()
  })
}).strict();
var isJSONRPCErrorResponse = (value) => JSONRPCErrorResponseSchema.safeParse(value).success;
var JSONRPCMessageSchema = union([
  JSONRPCRequestSchema,
  JSONRPCNotificationSchema,
  JSONRPCResultResponseSchema,
  JSONRPCErrorResponseSchema
]);
var JSONRPCResponseSchema = union([JSONRPCResultResponseSchema, JSONRPCErrorResponseSchema]);
var EmptyResultSchema = ResultSchema.strict();
var CancelledNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The ID of the request to cancel.
   *
   * This MUST correspond to the ID of a request previously issued in the same direction.
   */
  requestId: RequestIdSchema.optional(),
  /**
   * An optional string describing the reason for the cancellation. This MAY be logged or presented to the user.
   */
  reason: string2().optional()
});
var CancelledNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/cancelled"),
  params: CancelledNotificationParamsSchema
});
var IconSchema = object2({
  /**
   * URL or data URI for the icon.
   */
  src: string2(),
  /**
   * Optional MIME type for the icon.
   */
  mimeType: string2().optional(),
  /**
   * Optional array of strings that specify sizes at which the icon can be used.
   * Each string should be in WxH format (e.g., `"48x48"`, `"96x96"`) or `"any"` for scalable formats like SVG.
   *
   * If not provided, the client should assume that the icon can be used at any size.
   */
  sizes: array(string2()).optional(),
  /**
   * Optional specifier for the theme this icon is designed for. `light` indicates
   * the icon is designed to be used with a light background, and `dark` indicates
   * the icon is designed to be used with a dark background.
   *
   * If not provided, the client should assume the icon can be used with any theme.
   */
  theme: _enum(["light", "dark"]).optional()
});
var IconsSchema = object2({
  /**
   * Optional set of sized icons that the client can display in a user interface.
   *
   * Clients that support rendering icons MUST support at least the following MIME types:
   * - `image/png` - PNG images (safe, universal compatibility)
   * - `image/jpeg` (and `image/jpg`) - JPEG images (safe, universal compatibility)
   *
   * Clients that support rendering icons SHOULD also support:
   * - `image/svg+xml` - SVG images (scalable but requires security precautions)
   * - `image/webp` - WebP images (modern, efficient format)
   */
  icons: array(IconSchema).optional()
});
var BaseMetadataSchema = object2({
  /** Intended for programmatic or logical use, but used as a display name in past specs or fallback */
  name: string2(),
  /**
   * Intended for UI and end-user contexts — optimized to be human-readable and easily understood,
   * even by those unfamiliar with domain-specific terminology.
   *
   * If not provided, the name should be used for display (except for Tool,
   * where `annotations.title` should be given precedence over using `name`,
   * if present).
   */
  title: string2().optional()
});
var ImplementationSchema = BaseMetadataSchema.extend({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  version: string2(),
  /**
   * An optional URL of the website for this implementation.
   */
  websiteUrl: string2().optional(),
  /**
   * An optional human-readable description of what this implementation does.
   *
   * This can be used by clients or servers to provide context about their purpose
   * and capabilities. For example, a server might describe the types of resources
   * or tools it provides, while a client might describe its intended use case.
   */
  description: string2().optional()
});
var FormElicitationCapabilitySchema = intersection(object2({
  applyDefaults: boolean2().optional()
}), record(string2(), unknown()));
var ElicitationCapabilitySchema = preprocess((value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Object.keys(value).length === 0) {
      return { form: {} };
    }
  }
  return value;
}, intersection(object2({
  form: FormElicitationCapabilitySchema.optional(),
  url: AssertObjectSchema.optional()
}), record(string2(), unknown()).optional()));
var ClientTasksCapabilitySchema = looseObject({
  /**
   * Present if the client supports listing tasks.
   */
  list: AssertObjectSchema.optional(),
  /**
   * Present if the client supports cancelling tasks.
   */
  cancel: AssertObjectSchema.optional(),
  /**
   * Capabilities for task creation on specific request types.
   */
  requests: looseObject({
    /**
     * Task support for sampling requests.
     */
    sampling: looseObject({
      createMessage: AssertObjectSchema.optional()
    }).optional(),
    /**
     * Task support for elicitation requests.
     */
    elicitation: looseObject({
      create: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ServerTasksCapabilitySchema = looseObject({
  /**
   * Present if the server supports listing tasks.
   */
  list: AssertObjectSchema.optional(),
  /**
   * Present if the server supports cancelling tasks.
   */
  cancel: AssertObjectSchema.optional(),
  /**
   * Capabilities for task creation on specific request types.
   */
  requests: looseObject({
    /**
     * Task support for tool requests.
     */
    tools: looseObject({
      call: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ClientCapabilitiesSchema = object2({
  /**
   * Experimental, non-standard capabilities that the client supports.
   */
  experimental: record(string2(), AssertObjectSchema).optional(),
  /**
   * Present if the client supports sampling from an LLM.
   */
  sampling: object2({
    /**
     * Present if the client supports context inclusion via includeContext parameter.
     * If not declared, servers SHOULD only use `includeContext: "none"` (or omit it).
     */
    context: AssertObjectSchema.optional(),
    /**
     * Present if the client supports tool use via tools and toolChoice parameters.
     */
    tools: AssertObjectSchema.optional()
  }).optional(),
  /**
   * Present if the client supports eliciting user input.
   */
  elicitation: ElicitationCapabilitySchema.optional(),
  /**
   * Present if the client supports listing roots.
   */
  roots: object2({
    /**
     * Whether the client supports issuing notifications for changes to the roots list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the client supports task creation.
   */
  tasks: ClientTasksCapabilitySchema.optional(),
  /**
   * Extensions that the client supports. Keys are extension identifiers (vendor-prefix/extension-name).
   */
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The latest version of the Model Context Protocol that the client supports. The client MAY decide to support older versions as well.
   */
  protocolVersion: string2(),
  capabilities: ClientCapabilitiesSchema,
  clientInfo: ImplementationSchema
});
var InitializeRequestSchema = RequestSchema.extend({
  method: literal("initialize"),
  params: InitializeRequestParamsSchema
});
var ServerCapabilitiesSchema = object2({
  /**
   * Experimental, non-standard capabilities that the server supports.
   */
  experimental: record(string2(), AssertObjectSchema).optional(),
  /**
   * Present if the server supports sending log messages to the client.
   */
  logging: AssertObjectSchema.optional(),
  /**
   * Present if the server supports sending completions to the client.
   */
  completions: AssertObjectSchema.optional(),
  /**
   * Present if the server offers any prompt templates.
   */
  prompts: object2({
    /**
     * Whether this server supports issuing notifications for changes to the prompt list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server offers any resources to read.
   */
  resources: object2({
    /**
     * Whether this server supports clients subscribing to resource updates.
     */
    subscribe: boolean2().optional(),
    /**
     * Whether this server supports issuing notifications for changes to the resource list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server offers any tools to call.
   */
  tools: object2({
    /**
     * Whether this server supports issuing notifications for changes to the tool list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server supports task creation.
   */
  tasks: ServerTasksCapabilitySchema.optional(),
  /**
   * Extensions that the server supports. Keys are extension identifiers (vendor-prefix/extension-name).
   */
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeResultSchema = ResultSchema.extend({
  /**
   * The version of the Model Context Protocol that the server wants to use. This may not match the version that the client requested. If the client cannot support this version, it MUST disconnect.
   */
  protocolVersion: string2(),
  capabilities: ServerCapabilitiesSchema,
  serverInfo: ImplementationSchema,
  /**
   * Instructions describing how to use the server and its features.
   *
   * This can be used by clients to improve the LLM's understanding of available tools, resources, etc. It can be thought of like a "hint" to the model. For example, this information MAY be added to the system prompt.
   */
  instructions: string2().optional()
});
var InitializedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/initialized"),
  params: NotificationsParamsSchema.optional()
});
var PingRequestSchema = RequestSchema.extend({
  method: literal("ping"),
  params: BaseRequestParamsSchema.optional()
});
var ProgressSchema = object2({
  /**
   * The progress thus far. This should increase every time progress is made, even if the total is unknown.
   */
  progress: number2(),
  /**
   * Total number of items to process (or total progress required), if known.
   */
  total: optional(number2()),
  /**
   * An optional message describing the current progress.
   */
  message: optional(string2())
});
var ProgressNotificationParamsSchema = object2({
  ...NotificationsParamsSchema.shape,
  ...ProgressSchema.shape,
  /**
   * The progress token which was given in the initial request, used to associate this notification with the request that is proceeding.
   */
  progressToken: ProgressTokenSchema
});
var ProgressNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/progress"),
  params: ProgressNotificationParamsSchema
});
var PaginatedRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * An opaque token representing the current pagination position.
   * If provided, the server should return results starting after this cursor.
   */
  cursor: CursorSchema.optional()
});
var PaginatedRequestSchema = RequestSchema.extend({
  params: PaginatedRequestParamsSchema.optional()
});
var PaginatedResultSchema = ResultSchema.extend({
  /**
   * An opaque token representing the pagination position after the last returned result.
   * If present, there may be more results available.
   */
  nextCursor: CursorSchema.optional()
});
var TaskStatusSchema = _enum(["working", "input_required", "completed", "failed", "cancelled"]);
var TaskSchema = object2({
  taskId: string2(),
  status: TaskStatusSchema,
  /**
   * Time in milliseconds to keep task results available after completion.
   * If null, the task has unlimited lifetime until manually cleaned up.
   */
  ttl: union([number2(), _null3()]),
  /**
   * ISO 8601 timestamp when the task was created.
   */
  createdAt: string2(),
  /**
   * ISO 8601 timestamp when the task was last updated.
   */
  lastUpdatedAt: string2(),
  pollInterval: optional(number2()),
  /**
   * Optional diagnostic message for failed tasks or other status information.
   */
  statusMessage: optional(string2())
});
var CreateTaskResultSchema = ResultSchema.extend({
  task: TaskSchema
});
var TaskStatusNotificationParamsSchema = NotificationsParamsSchema.merge(TaskSchema);
var TaskStatusNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tasks/status"),
  params: TaskStatusNotificationParamsSchema
});
var GetTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/get"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskResultSchema = ResultSchema.merge(TaskSchema);
var GetTaskPayloadRequestSchema = RequestSchema.extend({
  method: literal("tasks/result"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskPayloadResultSchema = ResultSchema.loose();
var ListTasksRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tasks/list")
});
var ListTasksResultSchema = PaginatedResultSchema.extend({
  tasks: array(TaskSchema)
});
var CancelTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/cancel"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var CancelTaskResultSchema = ResultSchema.merge(TaskSchema);
var ResourceContentsSchema = object2({
  /**
   * The URI of this resource.
   */
  uri: string2(),
  /**
   * The MIME type of this resource, if known.
   */
  mimeType: optional(string2()),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var TextResourceContentsSchema = ResourceContentsSchema.extend({
  /**
   * The text of the item. This must only be set if the item can actually be represented as text (not binary data).
   */
  text: string2()
});
var Base64Schema = string2().refine((val) => {
  try {
    atob(val);
    return true;
  } catch {
    return false;
  }
}, { message: "Invalid Base64 string" });
var BlobResourceContentsSchema = ResourceContentsSchema.extend({
  /**
   * A base64-encoded string representing the binary data of the item.
   */
  blob: Base64Schema
});
var RoleSchema = _enum(["user", "assistant"]);
var AnnotationsSchema = object2({
  /**
   * Intended audience(s) for the resource.
   */
  audience: array(RoleSchema).optional(),
  /**
   * Importance hint for the resource, from 0 (least) to 1 (most).
   */
  priority: number2().min(0).max(1).optional(),
  /**
   * ISO 8601 timestamp for the most recent modification.
   */
  lastModified: iso_exports.datetime({ offset: true }).optional()
});
var ResourceSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * The URI of this resource.
   */
  uri: string2(),
  /**
   * A description of what this resource represents.
   *
   * This can be used by clients to improve the LLM's understanding of available resources. It can be thought of like a "hint" to the model.
   */
  description: optional(string2()),
  /**
   * The MIME type of this resource, if known.
   */
  mimeType: optional(string2()),
  /**
   * The size of the raw resource content, in bytes (i.e., before base64 encoding or any tokenization), if known.
   *
   * This can be used by Hosts to display file sizes and estimate context window usage.
   */
  size: optional(number2()),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ResourceTemplateSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * A URI template (according to RFC 6570) that can be used to construct resource URIs.
   */
  uriTemplate: string2(),
  /**
   * A description of what this template is for.
   *
   * This can be used by clients to improve the LLM's understanding of available resources. It can be thought of like a "hint" to the model.
   */
  description: optional(string2()),
  /**
   * The MIME type for all resources that match this template. This should only be included if all resources matching this template have the same type.
   */
  mimeType: optional(string2()),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ListResourcesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/list")
});
var ListResourcesResultSchema = PaginatedResultSchema.extend({
  resources: array(ResourceSchema)
});
var ListResourceTemplatesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/templates/list")
});
var ListResourceTemplatesResultSchema = PaginatedResultSchema.extend({
  resourceTemplates: array(ResourceTemplateSchema)
});
var ResourceRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The URI of the resource to read. The URI can use any protocol; it is up to the server how to interpret it.
   *
   * @format uri
   */
  uri: string2()
});
var ReadResourceRequestParamsSchema = ResourceRequestParamsSchema;
var ReadResourceRequestSchema = RequestSchema.extend({
  method: literal("resources/read"),
  params: ReadResourceRequestParamsSchema
});
var ReadResourceResultSchema = ResultSchema.extend({
  contents: array(union([TextResourceContentsSchema, BlobResourceContentsSchema]))
});
var ResourceListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var SubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var SubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/subscribe"),
  params: SubscribeRequestParamsSchema
});
var UnsubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var UnsubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/unsubscribe"),
  params: UnsubscribeRequestParamsSchema
});
var ResourceUpdatedNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The URI of the resource that has been updated. This might be a sub-resource of the one that the client actually subscribed to.
   */
  uri: string2()
});
var ResourceUpdatedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/updated"),
  params: ResourceUpdatedNotificationParamsSchema
});
var PromptArgumentSchema = object2({
  /**
   * The name of the argument.
   */
  name: string2(),
  /**
   * A human-readable description of the argument.
   */
  description: optional(string2()),
  /**
   * Whether this argument must be provided.
   */
  required: optional(boolean2())
});
var PromptSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * An optional description of what this prompt provides
   */
  description: optional(string2()),
  /**
   * A list of arguments to use for templating the prompt.
   */
  arguments: optional(array(PromptArgumentSchema)),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ListPromptsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("prompts/list")
});
var ListPromptsResultSchema = PaginatedResultSchema.extend({
  prompts: array(PromptSchema)
});
var GetPromptRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The name of the prompt or prompt template.
   */
  name: string2(),
  /**
   * Arguments to use for templating the prompt.
   */
  arguments: record(string2(), string2()).optional()
});
var GetPromptRequestSchema = RequestSchema.extend({
  method: literal("prompts/get"),
  params: GetPromptRequestParamsSchema
});
var TextContentSchema = object2({
  type: literal("text"),
  /**
   * The text content of the message.
   */
  text: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ImageContentSchema = object2({
  type: literal("image"),
  /**
   * The base64-encoded image data.
   */
  data: Base64Schema,
  /**
   * The MIME type of the image. Different providers may support different image types.
   */
  mimeType: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var AudioContentSchema = object2({
  type: literal("audio"),
  /**
   * The base64-encoded audio data.
   */
  data: Base64Schema,
  /**
   * The MIME type of the audio. Different providers may support different audio types.
   */
  mimeType: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ToolUseContentSchema = object2({
  type: literal("tool_use"),
  /**
   * The name of the tool to invoke.
   * Must match a tool name from the request's tools array.
   */
  name: string2(),
  /**
   * Unique identifier for this tool call.
   * Used to correlate with ToolResultContent in subsequent messages.
   */
  id: string2(),
  /**
   * Arguments to pass to the tool.
   * Must conform to the tool's inputSchema.
   */
  input: record(string2(), unknown()),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var EmbeddedResourceSchema = object2({
  type: literal("resource"),
  resource: union([TextResourceContentsSchema, BlobResourceContentsSchema]),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ResourceLinkSchema = ResourceSchema.extend({
  type: literal("resource_link")
});
var ContentBlockSchema = union([
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ResourceLinkSchema,
  EmbeddedResourceSchema
]);
var PromptMessageSchema = object2({
  role: RoleSchema,
  content: ContentBlockSchema
});
var GetPromptResultSchema = ResultSchema.extend({
  /**
   * An optional description for the prompt.
   */
  description: string2().optional(),
  messages: array(PromptMessageSchema)
});
var PromptListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/prompts/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ToolAnnotationsSchema = object2({
  /**
   * A human-readable title for the tool.
   */
  title: string2().optional(),
  /**
   * If true, the tool does not modify its environment.
   *
   * Default: false
   */
  readOnlyHint: boolean2().optional(),
  /**
   * If true, the tool may perform destructive updates to its environment.
   * If false, the tool performs only additive updates.
   *
   * (This property is meaningful only when `readOnlyHint == false`)
   *
   * Default: true
   */
  destructiveHint: boolean2().optional(),
  /**
   * If true, calling the tool repeatedly with the same arguments
   * will have no additional effect on the its environment.
   *
   * (This property is meaningful only when `readOnlyHint == false`)
   *
   * Default: false
   */
  idempotentHint: boolean2().optional(),
  /**
   * If true, this tool may interact with an "open world" of external
   * entities. If false, the tool's domain of interaction is closed.
   * For example, the world of a web search tool is open, whereas that
   * of a memory tool is not.
   *
   * Default: true
   */
  openWorldHint: boolean2().optional()
});
var ToolExecutionSchema = object2({
  /**
   * Indicates the tool's preference for task-augmented execution.
   * - "required": Clients MUST invoke the tool as a task
   * - "optional": Clients MAY invoke the tool as a task or normal request
   * - "forbidden": Clients MUST NOT attempt to invoke the tool as a task
   *
   * If not present, defaults to "forbidden".
   */
  taskSupport: _enum(["required", "optional", "forbidden"]).optional()
});
var ToolSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * A human-readable description of the tool.
   */
  description: string2().optional(),
  /**
   * A JSON Schema 2020-12 object defining the expected parameters for the tool.
   * Must have type: 'object' at the root level per MCP spec.
   */
  inputSchema: object2({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()),
  /**
   * An optional JSON Schema 2020-12 object defining the structure of the tool's output
   * returned in the structuredContent field of a CallToolResult.
   * Must have type: 'object' at the root level per MCP spec.
   */
  outputSchema: object2({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()).optional(),
  /**
   * Optional additional tool information.
   */
  annotations: ToolAnnotationsSchema.optional(),
  /**
   * Execution-related properties for this tool.
   */
  execution: ToolExecutionSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ListToolsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tools/list")
});
var ListToolsResultSchema = PaginatedResultSchema.extend({
  tools: array(ToolSchema)
});
var CallToolResultSchema = ResultSchema.extend({
  /**
   * A list of content objects that represent the result of the tool call.
   *
   * If the Tool does not define an outputSchema, this field MUST be present in the result.
   * For backwards compatibility, this field is always present, but it may be empty.
   */
  content: array(ContentBlockSchema).default([]),
  /**
   * An object containing structured tool output.
   *
   * If the Tool defines an outputSchema, this field MUST be present in the result, and contain a JSON object that matches the schema.
   */
  structuredContent: record(string2(), unknown()).optional(),
  /**
   * Whether the tool call ended in an error.
   *
   * If not set, this is assumed to be false (the call was successful).
   *
   * Any errors that originate from the tool SHOULD be reported inside the result
   * object, with `isError` set to true, _not_ as an MCP protocol-level error
   * response. Otherwise, the LLM would not be able to see that an error occurred
   * and self-correct.
   *
   * However, any errors in _finding_ the tool, an error indicating that the
   * server does not support tool calls, or any other exceptional conditions,
   * should be reported as an MCP error response.
   */
  isError: boolean2().optional()
});
var CompatibilityCallToolResultSchema = CallToolResultSchema.or(ResultSchema.extend({
  toolResult: unknown()
}));
var CallToolRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The name of the tool to call.
   */
  name: string2(),
  /**
   * Arguments to pass to the tool.
   */
  arguments: record(string2(), unknown()).optional()
});
var CallToolRequestSchema = RequestSchema.extend({
  method: literal("tools/call"),
  params: CallToolRequestParamsSchema
});
var ToolListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tools/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ListChangedOptionsBaseSchema = object2({
  /**
   * If true, the list will be refreshed automatically when a list changed notification is received.
   * The callback will be called with the updated list.
   *
   * If false, the callback will be called with null items, allowing manual refresh.
   *
   * @default true
   */
  autoRefresh: boolean2().default(true),
  /**
   * Debounce time in milliseconds for list changed notification processing.
   *
   * Multiple notifications received within this timeframe will only trigger one refresh.
   * Set to 0 to disable debouncing.
   *
   * @default 300
   */
  debounceMs: number2().int().nonnegative().default(300)
});
var LoggingLevelSchema = _enum(["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"]);
var SetLevelRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The level of logging that the client wants to receive from the server. The server should send all logs at this level and higher (i.e., more severe) to the client as notifications/logging/message.
   */
  level: LoggingLevelSchema
});
var SetLevelRequestSchema = RequestSchema.extend({
  method: literal("logging/setLevel"),
  params: SetLevelRequestParamsSchema
});
var LoggingMessageNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The severity of this log message.
   */
  level: LoggingLevelSchema,
  /**
   * An optional name of the logger issuing this message.
   */
  logger: string2().optional(),
  /**
   * The data to be logged, such as a string message or an object. Any JSON serializable type is allowed here.
   */
  data: unknown()
});
var LoggingMessageNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/message"),
  params: LoggingMessageNotificationParamsSchema
});
var ModelHintSchema = object2({
  /**
   * A hint for a model name.
   */
  name: string2().optional()
});
var ModelPreferencesSchema = object2({
  /**
   * Optional hints to use for model selection.
   */
  hints: array(ModelHintSchema).optional(),
  /**
   * How much to prioritize cost when selecting a model.
   */
  costPriority: number2().min(0).max(1).optional(),
  /**
   * How much to prioritize sampling speed (latency) when selecting a model.
   */
  speedPriority: number2().min(0).max(1).optional(),
  /**
   * How much to prioritize intelligence and capabilities when selecting a model.
   */
  intelligencePriority: number2().min(0).max(1).optional()
});
var ToolChoiceSchema = object2({
  /**
   * Controls when tools are used:
   * - "auto": Model decides whether to use tools (default)
   * - "required": Model MUST use at least one tool before completing
   * - "none": Model MUST NOT use any tools
   */
  mode: _enum(["auto", "required", "none"]).optional()
});
var ToolResultContentSchema = object2({
  type: literal("tool_result"),
  toolUseId: string2().describe("The unique identifier for the corresponding tool call."),
  content: array(ContentBlockSchema).default([]),
  structuredContent: object2({}).loose().optional(),
  isError: boolean2().optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var SamplingContentSchema = discriminatedUnion("type", [TextContentSchema, ImageContentSchema, AudioContentSchema]);
var SamplingMessageContentBlockSchema = discriminatedUnion("type", [
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ToolUseContentSchema,
  ToolResultContentSchema
]);
var SamplingMessageSchema = object2({
  role: RoleSchema,
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)]),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var CreateMessageRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  messages: array(SamplingMessageSchema),
  /**
   * The server's preferences for which model to select. The client MAY modify or omit this request.
   */
  modelPreferences: ModelPreferencesSchema.optional(),
  /**
   * An optional system prompt the server wants to use for sampling. The client MAY modify or omit this prompt.
   */
  systemPrompt: string2().optional(),
  /**
   * A request to include context from one or more MCP servers (including the caller), to be attached to the prompt.
   * The client MAY ignore this request.
   *
   * Default is "none". Values "thisServer" and "allServers" are soft-deprecated. Servers SHOULD only use these values if the client
   * declares ClientCapabilities.sampling.context. These values may be removed in future spec releases.
   */
  includeContext: _enum(["none", "thisServer", "allServers"]).optional(),
  temperature: number2().optional(),
  /**
   * The requested maximum number of tokens to sample (to prevent runaway completions).
   *
   * The client MAY choose to sample fewer tokens than the requested maximum.
   */
  maxTokens: number2().int(),
  stopSequences: array(string2()).optional(),
  /**
   * Optional metadata to pass through to the LLM provider. The format of this metadata is provider-specific.
   */
  metadata: AssertObjectSchema.optional(),
  /**
   * Tools that the model may use during generation.
   * The client MUST return an error if this field is provided but ClientCapabilities.sampling.tools is not declared.
   */
  tools: array(ToolSchema).optional(),
  /**
   * Controls how the model uses tools.
   * The client MUST return an error if this field is provided but ClientCapabilities.sampling.tools is not declared.
   * Default is `{ mode: "auto" }`.
   */
  toolChoice: ToolChoiceSchema.optional()
});
var CreateMessageRequestSchema = RequestSchema.extend({
  method: literal("sampling/createMessage"),
  params: CreateMessageRequestParamsSchema
});
var CreateMessageResultSchema = ResultSchema.extend({
  /**
   * The name of the model that generated the message.
   */
  model: string2(),
  /**
   * The reason why sampling stopped, if known.
   *
   * Standard values:
   * - "endTurn": Natural end of the assistant's turn
   * - "stopSequence": A stop sequence was encountered
   * - "maxTokens": Maximum token limit was reached
   *
   * This field is an open string to allow for provider-specific stop reasons.
   */
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens"]).or(string2())),
  role: RoleSchema,
  /**
   * Response content. Single content block (text, image, or audio).
   */
  content: SamplingContentSchema
});
var CreateMessageResultWithToolsSchema = ResultSchema.extend({
  /**
   * The name of the model that generated the message.
   */
  model: string2(),
  /**
   * The reason why sampling stopped, if known.
   *
   * Standard values:
   * - "endTurn": Natural end of the assistant's turn
   * - "stopSequence": A stop sequence was encountered
   * - "maxTokens": Maximum token limit was reached
   * - "toolUse": The model wants to use one or more tools
   *
   * This field is an open string to allow for provider-specific stop reasons.
   */
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens", "toolUse"]).or(string2())),
  role: RoleSchema,
  /**
   * Response content. May be a single block or array. May include ToolUseContent if stopReason is "toolUse".
   */
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)])
});
var BooleanSchemaSchema = object2({
  type: literal("boolean"),
  title: string2().optional(),
  description: string2().optional(),
  default: boolean2().optional()
});
var StringSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  minLength: number2().optional(),
  maxLength: number2().optional(),
  format: _enum(["email", "uri", "date", "date-time"]).optional(),
  default: string2().optional()
});
var NumberSchemaSchema = object2({
  type: _enum(["number", "integer"]),
  title: string2().optional(),
  description: string2().optional(),
  minimum: number2().optional(),
  maximum: number2().optional(),
  default: number2().optional()
});
var UntitledSingleSelectEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  default: string2().optional()
});
var TitledSingleSelectEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  oneOf: array(object2({
    const: string2(),
    title: string2()
  })),
  default: string2().optional()
});
var LegacyTitledEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  enumNames: array(string2()).optional(),
  default: string2().optional()
});
var SingleSelectEnumSchemaSchema = union([UntitledSingleSelectEnumSchemaSchema, TitledSingleSelectEnumSchemaSchema]);
var UntitledMultiSelectEnumSchemaSchema = object2({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object2({
    type: literal("string"),
    enum: array(string2())
  }),
  default: array(string2()).optional()
});
var TitledMultiSelectEnumSchemaSchema = object2({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object2({
    anyOf: array(object2({
      const: string2(),
      title: string2()
    }))
  }),
  default: array(string2()).optional()
});
var MultiSelectEnumSchemaSchema = union([UntitledMultiSelectEnumSchemaSchema, TitledMultiSelectEnumSchemaSchema]);
var EnumSchemaSchema = union([LegacyTitledEnumSchemaSchema, SingleSelectEnumSchemaSchema, MultiSelectEnumSchemaSchema]);
var PrimitiveSchemaDefinitionSchema = union([EnumSchemaSchema, BooleanSchemaSchema, StringSchemaSchema, NumberSchemaSchema]);
var ElicitRequestFormParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The elicitation mode.
   *
   * Optional for backward compatibility. Clients MUST treat missing mode as "form".
   */
  mode: literal("form").optional(),
  /**
   * The message to present to the user describing what information is being requested.
   */
  message: string2(),
  /**
   * A restricted subset of JSON Schema.
   * Only top-level properties are allowed, without nesting.
   */
  requestedSchema: object2({
    type: literal("object"),
    properties: record(string2(), PrimitiveSchemaDefinitionSchema),
    required: array(string2()).optional()
  })
});
var ElicitRequestURLParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The elicitation mode.
   */
  mode: literal("url"),
  /**
   * The message to present to the user explaining why the interaction is needed.
   */
  message: string2(),
  /**
   * The ID of the elicitation, which must be unique within the context of the server.
   * The client MUST treat this ID as an opaque value.
   */
  elicitationId: string2(),
  /**
   * The URL that the user should navigate to.
   */
  url: string2().url()
});
var ElicitRequestParamsSchema = union([ElicitRequestFormParamsSchema, ElicitRequestURLParamsSchema]);
var ElicitRequestSchema = RequestSchema.extend({
  method: literal("elicitation/create"),
  params: ElicitRequestParamsSchema
});
var ElicitationCompleteNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The ID of the elicitation that completed.
   */
  elicitationId: string2()
});
var ElicitationCompleteNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/elicitation/complete"),
  params: ElicitationCompleteNotificationParamsSchema
});
var ElicitResultSchema = ResultSchema.extend({
  /**
   * The user action in response to the elicitation.
   * - "accept": User submitted the form/confirmed the action
   * - "decline": User explicitly decline the action
   * - "cancel": User dismissed without making an explicit choice
   */
  action: _enum(["accept", "decline", "cancel"]),
  /**
   * The submitted form data, only present when action is "accept".
   * Contains values matching the requested schema.
   * Per MCP spec, content is "typically omitted" for decline/cancel actions.
   * We normalize null to undefined for leniency while maintaining type compatibility.
   */
  content: preprocess((val) => val === null ? void 0 : val, record(string2(), union([string2(), number2(), boolean2(), array(string2())])).optional())
});
var ResourceTemplateReferenceSchema = object2({
  type: literal("ref/resource"),
  /**
   * The URI or URI template of the resource.
   */
  uri: string2()
});
var PromptReferenceSchema = object2({
  type: literal("ref/prompt"),
  /**
   * The name of the prompt or prompt template
   */
  name: string2()
});
var CompleteRequestParamsSchema = BaseRequestParamsSchema.extend({
  ref: union([PromptReferenceSchema, ResourceTemplateReferenceSchema]),
  /**
   * The argument's information
   */
  argument: object2({
    /**
     * The name of the argument
     */
    name: string2(),
    /**
     * The value of the argument to use for completion matching.
     */
    value: string2()
  }),
  context: object2({
    /**
     * Previously-resolved variables in a URI template or prompt.
     */
    arguments: record(string2(), string2()).optional()
  }).optional()
});
var CompleteRequestSchema = RequestSchema.extend({
  method: literal("completion/complete"),
  params: CompleteRequestParamsSchema
});
var CompleteResultSchema = ResultSchema.extend({
  completion: looseObject({
    /**
     * An array of completion values. Must not exceed 100 items.
     */
    values: array(string2()).max(100),
    /**
     * The total number of completion options available. This can exceed the number of values actually sent in the response.
     */
    total: optional(number2().int()),
    /**
     * Indicates whether there are additional completion options beyond those provided in the current response, even if the exact total is unknown.
     */
    hasMore: optional(boolean2())
  })
});
var RootSchema = object2({
  /**
   * The URI identifying the root. This *must* start with file:// for now.
   */
  uri: string2().startsWith("file://"),
  /**
   * An optional name for the root.
   */
  name: string2().optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ListRootsRequestSchema = RequestSchema.extend({
  method: literal("roots/list"),
  params: BaseRequestParamsSchema.optional()
});
var ListRootsResultSchema = ResultSchema.extend({
  roots: array(RootSchema)
});
var RootsListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/roots/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ClientRequestSchema = union([
  PingRequestSchema,
  InitializeRequestSchema,
  CompleteRequestSchema,
  SetLevelRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
  CallToolRequestSchema,
  ListToolsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ClientNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  InitializedNotificationSchema,
  RootsListChangedNotificationSchema,
  TaskStatusNotificationSchema
]);
var ClientResultSchema = union([
  EmptyResultSchema,
  CreateMessageResultSchema,
  CreateMessageResultWithToolsSchema,
  ElicitResultSchema,
  ListRootsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);
var ServerRequestSchema = union([
  PingRequestSchema,
  CreateMessageRequestSchema,
  ElicitRequestSchema,
  ListRootsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ServerNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  LoggingMessageNotificationSchema,
  ResourceUpdatedNotificationSchema,
  ResourceListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
  PromptListChangedNotificationSchema,
  TaskStatusNotificationSchema,
  ElicitationCompleteNotificationSchema
]);
var ServerResultSchema = union([
  EmptyResultSchema,
  InitializeResultSchema,
  CompleteResultSchema,
  GetPromptResultSchema,
  ListPromptsResultSchema,
  ListResourcesResultSchema,
  ListResourceTemplatesResultSchema,
  ReadResourceResultSchema,
  CallToolResultSchema,
  ListToolsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);
var McpError = class _McpError extends Error {
  constructor(code, message, data) {
    super(`MCP error ${code}: ${message}`);
    this.code = code;
    this.data = data;
    this.name = "McpError";
  }
  /**
   * Factory method to create the appropriate error type based on the error code and data
   */
  static fromError(code, message, data) {
    if (code === ErrorCode.UrlElicitationRequired && data) {
      const errorData = data;
      if (errorData.elicitations) {
        return new UrlElicitationRequiredError(errorData.elicitations, message);
      }
    }
    return new _McpError(code, message, data);
  }
};
var UrlElicitationRequiredError = class extends McpError {
  constructor(elicitations, message = `URL elicitation${elicitations.length > 1 ? "s" : ""} required`) {
    super(ErrorCode.UrlElicitationRequired, message, {
      elicitations
    });
  }
  get elicitations() {
    return this.data?.elicitations ?? [];
  }
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/interfaces.js
function isTerminal(status) {
  return status === "completed" || status === "failed" || status === "cancelled";
}

// node_modules/zod-to-json-schema/dist/esm/parsers/string.js
var ALPHA_NUMERIC = new Set("ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789");

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-json-schema-compat.js
function getMethodLiteral(schema) {
  const shape = getObjectShape(schema);
  const methodSchema = shape?.method;
  if (!methodSchema) {
    throw new Error("Schema is missing a method literal");
  }
  const value = getLiteralValue(methodSchema);
  if (typeof value !== "string") {
    throw new Error("Schema method literal must be a string");
  }
  return value;
}
function parseWithCompat(schema, data) {
  const result2 = safeParse2(schema, data);
  if (!result2.success) {
    throw result2.error;
  }
  return result2.data;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js
var DEFAULT_REQUEST_TIMEOUT_MSEC = 6e4;
var Protocol = class {
  constructor(_options) {
    this._options = _options;
    this._requestMessageId = 0;
    this._requestHandlers = /* @__PURE__ */ new Map();
    this._requestHandlerAbortControllers = /* @__PURE__ */ new Map();
    this._notificationHandlers = /* @__PURE__ */ new Map();
    this._responseHandlers = /* @__PURE__ */ new Map();
    this._progressHandlers = /* @__PURE__ */ new Map();
    this._timeoutInfo = /* @__PURE__ */ new Map();
    this._pendingDebouncedNotifications = /* @__PURE__ */ new Set();
    this._taskProgressTokens = /* @__PURE__ */ new Map();
    this._requestResolvers = /* @__PURE__ */ new Map();
    this.setNotificationHandler(CancelledNotificationSchema, (notification) => {
      this._oncancel(notification);
    });
    this.setNotificationHandler(ProgressNotificationSchema, (notification) => {
      this._onprogress(notification);
    });
    this.setRequestHandler(
      PingRequestSchema,
      // Automatic pong by default.
      (_request) => ({})
    );
    this._taskStore = _options?.taskStore;
    this._taskMessageQueue = _options?.taskMessageQueue;
    if (this._taskStore) {
      this.setRequestHandler(GetTaskRequestSchema, async (request, extra) => {
        const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return {
          ...task
        };
      });
      this.setRequestHandler(GetTaskPayloadRequestSchema, async (request, extra) => {
        const handleTaskResult = async () => {
          const taskId = request.params.taskId;
          if (this._taskMessageQueue) {
            let queuedMessage;
            while (queuedMessage = await this._taskMessageQueue.dequeue(taskId, extra.sessionId)) {
              if (queuedMessage.type === "response" || queuedMessage.type === "error") {
                const message = queuedMessage.message;
                const requestId = message.id;
                const resolver = this._requestResolvers.get(requestId);
                if (resolver) {
                  this._requestResolvers.delete(requestId);
                  if (queuedMessage.type === "response") {
                    resolver(message);
                  } else {
                    const errorMessage = message;
                    const error2 = new McpError(errorMessage.error.code, errorMessage.error.message, errorMessage.error.data);
                    resolver(error2);
                  }
                } else {
                  const messageType = queuedMessage.type === "response" ? "Response" : "Error";
                  this._onerror(new Error(`${messageType} handler missing for request ${requestId}`));
                }
                continue;
              }
              await this._transport?.send(queuedMessage.message, { relatedRequestId: extra.requestId });
            }
          }
          const task = await this._taskStore.getTask(taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          }
          if (!isTerminal(task.status)) {
            await this._waitForTaskUpdate(taskId, extra.signal);
            return await handleTaskResult();
          }
          if (isTerminal(task.status)) {
            const result2 = await this._taskStore.getTaskResult(taskId, extra.sessionId);
            this._clearTaskQueue(taskId);
            return {
              ...result2,
              _meta: {
                ...result2._meta,
                [RELATED_TASK_META_KEY]: {
                  taskId
                }
              }
            };
          }
          return await handleTaskResult();
        };
        return await handleTaskResult();
      });
      this.setRequestHandler(ListTasksRequestSchema, async (request, extra) => {
        try {
          const { tasks, nextCursor } = await this._taskStore.listTasks(request.params?.cursor, extra.sessionId);
          return {
            tasks,
            nextCursor,
            _meta: {}
          };
        } catch (error2) {
          throw new McpError(ErrorCode.InvalidParams, `Failed to list tasks: ${error2 instanceof Error ? error2.message : String(error2)}`);
        }
      });
      this.setRequestHandler(CancelTaskRequestSchema, async (request, extra) => {
        try {
          const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${request.params.taskId}`);
          }
          if (isTerminal(task.status)) {
            throw new McpError(ErrorCode.InvalidParams, `Cannot cancel task in terminal status: ${task.status}`);
          }
          await this._taskStore.updateTaskStatus(request.params.taskId, "cancelled", "Client cancelled task execution.", extra.sessionId);
          this._clearTaskQueue(request.params.taskId);
          const cancelledTask = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!cancelledTask) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found after cancellation: ${request.params.taskId}`);
          }
          return {
            _meta: {},
            ...cancelledTask
          };
        } catch (error2) {
          if (error2 instanceof McpError) {
            throw error2;
          }
          throw new McpError(ErrorCode.InvalidRequest, `Failed to cancel task: ${error2 instanceof Error ? error2.message : String(error2)}`);
        }
      });
    }
  }
  async _oncancel(notification) {
    if (!notification.params.requestId) {
      return;
    }
    const controller = this._requestHandlerAbortControllers.get(notification.params.requestId);
    controller?.abort(notification.params.reason);
  }
  _setupTimeout(messageId, timeout, maxTotalTimeout, onTimeout, resetTimeoutOnProgress = false) {
    this._timeoutInfo.set(messageId, {
      timeoutId: setTimeout(onTimeout, timeout),
      startTime: Date.now(),
      timeout,
      maxTotalTimeout,
      resetTimeoutOnProgress,
      onTimeout
    });
  }
  _resetTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (!info)
      return false;
    const totalElapsed = Date.now() - info.startTime;
    if (info.maxTotalTimeout && totalElapsed >= info.maxTotalTimeout) {
      this._timeoutInfo.delete(messageId);
      throw McpError.fromError(ErrorCode.RequestTimeout, "Maximum total timeout exceeded", {
        maxTotalTimeout: info.maxTotalTimeout,
        totalElapsed
      });
    }
    clearTimeout(info.timeoutId);
    info.timeoutId = setTimeout(info.onTimeout, info.timeout);
    return true;
  }
  _cleanupTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (info) {
      clearTimeout(info.timeoutId);
      this._timeoutInfo.delete(messageId);
    }
  }
  /**
   * Attaches to the given transport, starts it, and starts listening for messages.
   *
   * The Protocol object assumes ownership of the Transport, replacing any callbacks that have already been set, and expects that it is the only user of the Transport instance going forward.
   */
  async connect(transport) {
    if (this._transport) {
      throw new Error("Already connected to a transport. Call close() before connecting to a new transport, or use a separate Protocol instance per connection.");
    }
    this._transport = transport;
    const _onclose = this.transport?.onclose;
    this._transport.onclose = () => {
      _onclose?.();
      this._onclose();
    };
    const _onerror = this.transport?.onerror;
    this._transport.onerror = (error2) => {
      _onerror?.(error2);
      this._onerror(error2);
    };
    const _onmessage = this._transport?.onmessage;
    this._transport.onmessage = (message, extra) => {
      _onmessage?.(message, extra);
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
        this._onresponse(message);
      } else if (isJSONRPCRequest(message)) {
        this._onrequest(message, extra);
      } else if (isJSONRPCNotification(message)) {
        this._onnotification(message);
      } else {
        this._onerror(new Error(`Unknown message type: ${JSON.stringify(message)}`));
      }
    };
    await this._transport.start();
  }
  _onclose() {
    const responseHandlers = this._responseHandlers;
    this._responseHandlers = /* @__PURE__ */ new Map();
    this._progressHandlers.clear();
    this._taskProgressTokens.clear();
    this._pendingDebouncedNotifications.clear();
    for (const info of this._timeoutInfo.values()) {
      clearTimeout(info.timeoutId);
    }
    this._timeoutInfo.clear();
    for (const controller of this._requestHandlerAbortControllers.values()) {
      controller.abort();
    }
    this._requestHandlerAbortControllers.clear();
    const error2 = McpError.fromError(ErrorCode.ConnectionClosed, "Connection closed");
    this._transport = void 0;
    this.onclose?.();
    for (const handler of responseHandlers.values()) {
      handler(error2);
    }
  }
  _onerror(error2) {
    this.onerror?.(error2);
  }
  _onnotification(notification) {
    const handler = this._notificationHandlers.get(notification.method) ?? this.fallbackNotificationHandler;
    if (handler === void 0) {
      return;
    }
    Promise.resolve().then(() => handler(notification)).catch((error2) => this._onerror(new Error(`Uncaught error in notification handler: ${error2}`)));
  }
  _onrequest(request, extra) {
    const handler = this._requestHandlers.get(request.method) ?? this.fallbackRequestHandler;
    const capturedTransport = this._transport;
    const relatedTaskId = request.params?._meta?.[RELATED_TASK_META_KEY]?.taskId;
    if (handler === void 0) {
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: ErrorCode.MethodNotFound,
          message: "Method not found"
        }
      };
      if (relatedTaskId && this._taskMessageQueue) {
        this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId).catch((error2) => this._onerror(new Error(`Failed to enqueue error response: ${error2}`)));
      } else {
        capturedTransport?.send(errorResponse).catch((error2) => this._onerror(new Error(`Failed to send an error response: ${error2}`)));
      }
      return;
    }
    const abortController = new AbortController();
    this._requestHandlerAbortControllers.set(request.id, abortController);
    const taskCreationParams = isTaskAugmentedRequestParams(request.params) ? request.params.task : void 0;
    const taskStore = this._taskStore ? this.requestTaskStore(request, capturedTransport?.sessionId) : void 0;
    const fullExtra = {
      signal: abortController.signal,
      sessionId: capturedTransport?.sessionId,
      _meta: request.params?._meta,
      sendNotification: async (notification) => {
        if (abortController.signal.aborted)
          return;
        const notificationOptions = { relatedRequestId: request.id };
        if (relatedTaskId) {
          notificationOptions.relatedTask = { taskId: relatedTaskId };
        }
        await this.notification(notification, notificationOptions);
      },
      sendRequest: async (r, resultSchema, options) => {
        if (abortController.signal.aborted) {
          throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
        }
        const requestOptions = { ...options, relatedRequestId: request.id };
        if (relatedTaskId && !requestOptions.relatedTask) {
          requestOptions.relatedTask = { taskId: relatedTaskId };
        }
        const effectiveTaskId = requestOptions.relatedTask?.taskId ?? relatedTaskId;
        if (effectiveTaskId && taskStore) {
          await taskStore.updateTaskStatus(effectiveTaskId, "input_required");
        }
        return await this.request(r, resultSchema, requestOptions);
      },
      authInfo: extra?.authInfo,
      requestId: request.id,
      requestInfo: extra?.requestInfo,
      taskId: relatedTaskId,
      taskStore,
      taskRequestedTtl: taskCreationParams?.ttl,
      closeSSEStream: extra?.closeSSEStream,
      closeStandaloneSSEStream: extra?.closeStandaloneSSEStream
    };
    Promise.resolve().then(() => {
      if (taskCreationParams) {
        this.assertTaskHandlerCapability(request.method);
      }
    }).then(() => handler(request, fullExtra)).then(async (result2) => {
      if (abortController.signal.aborted) {
        return;
      }
      const response = {
        result: result2,
        jsonrpc: "2.0",
        id: request.id
      };
      if (relatedTaskId && this._taskMessageQueue) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "response",
          message: response,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(response);
      }
    }, async (error2) => {
      if (abortController.signal.aborted) {
        return;
      }
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: Number.isSafeInteger(error2["code"]) ? error2["code"] : ErrorCode.InternalError,
          message: error2.message ?? "Internal error",
          ...error2["data"] !== void 0 && { data: error2["data"] }
        }
      };
      if (relatedTaskId && this._taskMessageQueue) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(errorResponse);
      }
    }).catch((error2) => this._onerror(new Error(`Failed to send response: ${error2}`))).finally(() => {
      if (this._requestHandlerAbortControllers.get(request.id) === abortController) {
        this._requestHandlerAbortControllers.delete(request.id);
      }
    });
  }
  _onprogress(notification) {
    const { progressToken, ...params } = notification.params;
    const messageId = Number(progressToken);
    const handler = this._progressHandlers.get(messageId);
    if (!handler) {
      this._onerror(new Error(`Received a progress notification for an unknown token: ${JSON.stringify(notification)}`));
      return;
    }
    const responseHandler = this._responseHandlers.get(messageId);
    const timeoutInfo = this._timeoutInfo.get(messageId);
    if (timeoutInfo && responseHandler && timeoutInfo.resetTimeoutOnProgress) {
      try {
        this._resetTimeout(messageId);
      } catch (error2) {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        responseHandler(error2);
        return;
      }
    }
    handler(params);
  }
  _onresponse(response) {
    const messageId = Number(response.id);
    const resolver = this._requestResolvers.get(messageId);
    if (resolver) {
      this._requestResolvers.delete(messageId);
      if (isJSONRPCResultResponse(response)) {
        resolver(response);
      } else {
        const error2 = new McpError(response.error.code, response.error.message, response.error.data);
        resolver(error2);
      }
      return;
    }
    const handler = this._responseHandlers.get(messageId);
    if (handler === void 0) {
      this._onerror(new Error(`Received a response for an unknown message ID: ${JSON.stringify(response)}`));
      return;
    }
    this._responseHandlers.delete(messageId);
    this._cleanupTimeout(messageId);
    let isTaskResponse = false;
    if (isJSONRPCResultResponse(response) && response.result && typeof response.result === "object") {
      const result2 = response.result;
      if (result2.task && typeof result2.task === "object") {
        const task = result2.task;
        if (typeof task.taskId === "string") {
          isTaskResponse = true;
          this._taskProgressTokens.set(task.taskId, messageId);
        }
      }
    }
    if (!isTaskResponse) {
      this._progressHandlers.delete(messageId);
    }
    if (isJSONRPCResultResponse(response)) {
      handler(response);
    } else {
      const error2 = McpError.fromError(response.error.code, response.error.message, response.error.data);
      handler(error2);
    }
  }
  get transport() {
    return this._transport;
  }
  /**
   * Closes the connection.
   */
  async close() {
    await this._transport?.close();
  }
  /**
   * Sends a request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * @example
   * ```typescript
   * const stream = protocol.requestStream(request, resultSchema, options);
   * for await (const message of stream) {
   *   switch (message.type) {
   *     case 'taskCreated':
   *       console.log('Task created:', message.task.taskId);
   *       break;
   *     case 'taskStatus':
   *       console.log('Task status:', message.task.status);
   *       break;
   *     case 'result':
   *       console.log('Final result:', message.result);
   *       break;
   *     case 'error':
   *       console.error('Error:', message.error);
   *       break;
   *   }
   * }
   * ```
   *
   * @experimental Use `client.experimental.tasks.requestStream()` to access this method.
   */
  async *requestStream(request, resultSchema, options) {
    const { task } = options ?? {};
    if (!task) {
      try {
        const result2 = await this.request(request, resultSchema, options);
        yield { type: "result", result: result2 };
      } catch (error2) {
        yield {
          type: "error",
          error: error2 instanceof McpError ? error2 : new McpError(ErrorCode.InternalError, String(error2))
        };
      }
      return;
    }
    let taskId;
    try {
      const createResult = await this.request(request, CreateTaskResultSchema, options);
      if (createResult.task) {
        taskId = createResult.task.taskId;
        yield { type: "taskCreated", task: createResult.task };
      } else {
        throw new McpError(ErrorCode.InternalError, "Task creation did not return a task");
      }
      while (true) {
        const task2 = await this.getTask({ taskId }, options);
        yield { type: "taskStatus", task: task2 };
        if (isTerminal(task2.status)) {
          if (task2.status === "completed") {
            const result2 = await this.getTaskResult({ taskId }, resultSchema, options);
            yield { type: "result", result: result2 };
          } else if (task2.status === "failed") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} failed`)
            };
          } else if (task2.status === "cancelled") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} was cancelled`)
            };
          }
          return;
        }
        if (task2.status === "input_required") {
          const result2 = await this.getTaskResult({ taskId }, resultSchema, options);
          yield { type: "result", result: result2 };
          return;
        }
        const pollInterval = task2.pollInterval ?? this._options?.defaultTaskPollInterval ?? 1e3;
        await new Promise((resolve11) => setTimeout(resolve11, pollInterval));
        options?.signal?.throwIfAborted();
      }
    } catch (error2) {
      yield {
        type: "error",
        error: error2 instanceof McpError ? error2 : new McpError(ErrorCode.InternalError, String(error2))
      };
    }
  }
  /**
   * Sends a request and waits for a response.
   *
   * Do not use this method to emit notifications! Use notification() instead.
   */
  request(request, resultSchema, options) {
    const { relatedRequestId, resumptionToken, onresumptiontoken, task, relatedTask } = options ?? {};
    return new Promise((resolve11, reject) => {
      const earlyReject = (error2) => {
        reject(error2);
      };
      if (!this._transport) {
        earlyReject(new Error("Not connected"));
        return;
      }
      if (this._options?.enforceStrictCapabilities === true) {
        try {
          this.assertCapabilityForMethod(request.method);
          if (task) {
            this.assertTaskCapability(request.method);
          }
        } catch (e) {
          earlyReject(e);
          return;
        }
      }
      options?.signal?.throwIfAborted();
      const messageId = this._requestMessageId++;
      const jsonrpcRequest = {
        ...request,
        jsonrpc: "2.0",
        id: messageId
      };
      if (options?.onprogress) {
        this._progressHandlers.set(messageId, options.onprogress);
        jsonrpcRequest.params = {
          ...request.params,
          _meta: {
            ...request.params?._meta || {},
            progressToken: messageId
          }
        };
      }
      if (task) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          task
        };
      }
      if (relatedTask) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          _meta: {
            ...jsonrpcRequest.params?._meta || {},
            [RELATED_TASK_META_KEY]: relatedTask
          }
        };
      }
      const cancel = (reason) => {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        this._transport?.send({
          jsonrpc: "2.0",
          method: "notifications/cancelled",
          params: {
            requestId: messageId,
            reason: String(reason)
          }
        }, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error3) => this._onerror(new Error(`Failed to send cancellation: ${error3}`)));
        const error2 = reason instanceof McpError ? reason : new McpError(ErrorCode.RequestTimeout, String(reason));
        reject(error2);
      };
      this._responseHandlers.set(messageId, (response) => {
        if (options?.signal?.aborted) {
          return;
        }
        if (response instanceof Error) {
          return reject(response);
        }
        try {
          const parseResult = safeParse2(resultSchema, response.result);
          if (!parseResult.success) {
            reject(parseResult.error);
          } else {
            resolve11(parseResult.data);
          }
        } catch (error2) {
          reject(error2);
        }
      });
      options?.signal?.addEventListener("abort", () => {
        cancel(options?.signal?.reason);
      });
      const timeout = options?.timeout ?? DEFAULT_REQUEST_TIMEOUT_MSEC;
      const timeoutHandler = () => cancel(McpError.fromError(ErrorCode.RequestTimeout, "Request timed out", { timeout }));
      this._setupTimeout(messageId, timeout, options?.maxTotalTimeout, timeoutHandler, options?.resetTimeoutOnProgress ?? false);
      const relatedTaskId = relatedTask?.taskId;
      if (relatedTaskId) {
        const responseResolver = (response) => {
          const handler = this._responseHandlers.get(messageId);
          if (handler) {
            handler(response);
          } else {
            this._onerror(new Error(`Response handler missing for side-channeled request ${messageId}`));
          }
        };
        this._requestResolvers.set(messageId, responseResolver);
        this._enqueueTaskMessage(relatedTaskId, {
          type: "request",
          message: jsonrpcRequest,
          timestamp: Date.now()
        }).catch((error2) => {
          this._cleanupTimeout(messageId);
          reject(error2);
        });
      } else {
        this._transport.send(jsonrpcRequest, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error2) => {
          this._cleanupTimeout(messageId);
          reject(error2);
        });
      }
    });
  }
  /**
   * Gets the current status of a task.
   *
   * @experimental Use `client.experimental.tasks.getTask()` to access this method.
   */
  async getTask(params, options) {
    return this.request({ method: "tasks/get", params }, GetTaskResultSchema, options);
  }
  /**
   * Retrieves the result of a completed task.
   *
   * @experimental Use `client.experimental.tasks.getTaskResult()` to access this method.
   */
  async getTaskResult(params, resultSchema, options) {
    return this.request({ method: "tasks/result", params }, resultSchema, options);
  }
  /**
   * Lists tasks, optionally starting from a pagination cursor.
   *
   * @experimental Use `client.experimental.tasks.listTasks()` to access this method.
   */
  async listTasks(params, options) {
    return this.request({ method: "tasks/list", params }, ListTasksResultSchema, options);
  }
  /**
   * Cancels a specific task.
   *
   * @experimental Use `client.experimental.tasks.cancelTask()` to access this method.
   */
  async cancelTask(params, options) {
    return this.request({ method: "tasks/cancel", params }, CancelTaskResultSchema, options);
  }
  /**
   * Emits a notification, which is a one-way message that does not expect a response.
   */
  async notification(notification, options) {
    if (!this._transport) {
      throw new Error("Not connected");
    }
    this.assertNotificationCapability(notification.method);
    const relatedTaskId = options?.relatedTask?.taskId;
    if (relatedTaskId) {
      const jsonrpcNotification2 = {
        ...notification,
        jsonrpc: "2.0",
        params: {
          ...notification.params,
          _meta: {
            ...notification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
      await this._enqueueTaskMessage(relatedTaskId, {
        type: "notification",
        message: jsonrpcNotification2,
        timestamp: Date.now()
      });
      return;
    }
    const debouncedMethods = this._options?.debouncedNotificationMethods ?? [];
    const canDebounce = debouncedMethods.includes(notification.method) && !notification.params && !options?.relatedRequestId && !options?.relatedTask;
    if (canDebounce) {
      if (this._pendingDebouncedNotifications.has(notification.method)) {
        return;
      }
      this._pendingDebouncedNotifications.add(notification.method);
      Promise.resolve().then(() => {
        this._pendingDebouncedNotifications.delete(notification.method);
        if (!this._transport) {
          return;
        }
        let jsonrpcNotification2 = {
          ...notification,
          jsonrpc: "2.0"
        };
        if (options?.relatedTask) {
          jsonrpcNotification2 = {
            ...jsonrpcNotification2,
            params: {
              ...jsonrpcNotification2.params,
              _meta: {
                ...jsonrpcNotification2.params?._meta || {},
                [RELATED_TASK_META_KEY]: options.relatedTask
              }
            }
          };
        }
        this._transport?.send(jsonrpcNotification2, options).catch((error2) => this._onerror(error2));
      });
      return;
    }
    let jsonrpcNotification = {
      ...notification,
      jsonrpc: "2.0"
    };
    if (options?.relatedTask) {
      jsonrpcNotification = {
        ...jsonrpcNotification,
        params: {
          ...jsonrpcNotification.params,
          _meta: {
            ...jsonrpcNotification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
    }
    await this._transport.send(jsonrpcNotification, options);
  }
  /**
   * Registers a handler to invoke when this protocol object receives a request with the given method.
   *
   * Note that this will replace any previous request handler for the same method.
   */
  setRequestHandler(requestSchema, handler) {
    const method = getMethodLiteral(requestSchema);
    this.assertRequestHandlerCapability(method);
    this._requestHandlers.set(method, (request, extra) => {
      const parsed = parseWithCompat(requestSchema, request);
      return Promise.resolve(handler(parsed, extra));
    });
  }
  /**
   * Removes the request handler for the given method.
   */
  removeRequestHandler(method) {
    this._requestHandlers.delete(method);
  }
  /**
   * Asserts that a request handler has not already been set for the given method, in preparation for a new one being automatically installed.
   */
  assertCanSetRequestHandler(method) {
    if (this._requestHandlers.has(method)) {
      throw new Error(`A request handler for ${method} already exists, which would be overridden`);
    }
  }
  /**
   * Registers a handler to invoke when this protocol object receives a notification with the given method.
   *
   * Note that this will replace any previous notification handler for the same method.
   */
  setNotificationHandler(notificationSchema, handler) {
    const method = getMethodLiteral(notificationSchema);
    this._notificationHandlers.set(method, (notification) => {
      const parsed = parseWithCompat(notificationSchema, notification);
      return Promise.resolve(handler(parsed));
    });
  }
  /**
   * Removes the notification handler for the given method.
   */
  removeNotificationHandler(method) {
    this._notificationHandlers.delete(method);
  }
  /**
   * Cleans up the progress handler associated with a task.
   * This should be called when a task reaches a terminal status.
   */
  _cleanupTaskProgressHandler(taskId) {
    const progressToken = this._taskProgressTokens.get(taskId);
    if (progressToken !== void 0) {
      this._progressHandlers.delete(progressToken);
      this._taskProgressTokens.delete(taskId);
    }
  }
  /**
   * Enqueues a task-related message for side-channel delivery via tasks/result.
   * @param taskId The task ID to associate the message with
   * @param message The message to enqueue
   * @param sessionId Optional session ID for binding the operation to a specific session
   * @throws Error if taskStore is not configured or if enqueue fails (e.g., queue overflow)
   *
   * Note: If enqueue fails, it's the TaskMessageQueue implementation's responsibility to handle
   * the error appropriately (e.g., by failing the task, logging, etc.). The Protocol layer
   * simply propagates the error.
   */
  async _enqueueTaskMessage(taskId, message, sessionId) {
    if (!this._taskStore || !this._taskMessageQueue) {
      throw new Error("Cannot enqueue task message: taskStore and taskMessageQueue are not configured");
    }
    const maxQueueSize = this._options?.maxTaskQueueSize;
    await this._taskMessageQueue.enqueue(taskId, message, sessionId, maxQueueSize);
  }
  /**
   * Clears the message queue for a task and rejects any pending request resolvers.
   * @param taskId The task ID whose queue should be cleared
   * @param sessionId Optional session ID for binding the operation to a specific session
   */
  async _clearTaskQueue(taskId, sessionId) {
    if (this._taskMessageQueue) {
      const messages = await this._taskMessageQueue.dequeueAll(taskId, sessionId);
      for (const message of messages) {
        if (message.type === "request" && isJSONRPCRequest(message.message)) {
          const requestId = message.message.id;
          const resolver = this._requestResolvers.get(requestId);
          if (resolver) {
            resolver(new McpError(ErrorCode.InternalError, "Task cancelled or completed"));
            this._requestResolvers.delete(requestId);
          } else {
            this._onerror(new Error(`Resolver missing for request ${requestId} during task ${taskId} cleanup`));
          }
        }
      }
    }
  }
  /**
   * Waits for a task update (new messages or status change) with abort signal support.
   * Uses polling to check for updates at the task's configured poll interval.
   * @param taskId The task ID to wait for
   * @param signal Abort signal to cancel the wait
   * @returns Promise that resolves when an update occurs or rejects if aborted
   */
  async _waitForTaskUpdate(taskId, signal) {
    let interval = this._options?.defaultTaskPollInterval ?? 1e3;
    try {
      const task = await this._taskStore?.getTask(taskId);
      if (task?.pollInterval) {
        interval = task.pollInterval;
      }
    } catch {
    }
    return new Promise((resolve11, reject) => {
      if (signal.aborted) {
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
        return;
      }
      const timeoutId = setTimeout(resolve11, interval);
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId);
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
      }, { once: true });
    });
  }
  requestTaskStore(request, sessionId) {
    const taskStore = this._taskStore;
    if (!taskStore) {
      throw new Error("No task store configured");
    }
    return {
      createTask: async (taskParams) => {
        if (!request) {
          throw new Error("No request provided");
        }
        return await taskStore.createTask(taskParams, request.id, {
          method: request.method,
          params: request.params
        }, sessionId);
      },
      getTask: async (taskId) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return task;
      },
      storeTaskResult: async (taskId, status, result2) => {
        await taskStore.storeTaskResult(taskId, status, result2, sessionId);
        const task = await taskStore.getTask(taskId, sessionId);
        if (task) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: task
          });
          await this.notification(notification);
          if (isTerminal(task.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      getTaskResult: (taskId) => {
        return taskStore.getTaskResult(taskId, sessionId);
      },
      updateTaskStatus: async (taskId, status, statusMessage) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, `Task "${taskId}" not found - it may have been cleaned up`);
        }
        if (isTerminal(task.status)) {
          throw new McpError(ErrorCode.InvalidParams, `Cannot update task "${taskId}" from terminal status "${task.status}" to "${status}". Terminal states (completed, failed, cancelled) cannot transition to other states.`);
        }
        await taskStore.updateTaskStatus(taskId, status, statusMessage, sessionId);
        const updatedTask = await taskStore.getTask(taskId, sessionId);
        if (updatedTask) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: updatedTask
          });
          await this.notification(notification);
          if (isTerminal(updatedTask.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      listTasks: (cursor) => {
        return taskStore.listTasks(cursor, sessionId);
      }
    };
  }
};
function isPlainObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function mergeCapabilities(base, additional) {
  const result2 = { ...base };
  for (const key in additional) {
    const k = key;
    const addValue = additional[k];
    if (addValue === void 0)
      continue;
    const baseValue = result2[k];
    if (isPlainObject2(baseValue) && isPlainObject2(addValue)) {
      result2[k] = { ...baseValue, ...addValue };
    } else {
      result2[k] = addValue;
    }
  }
  return result2;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/validation/ajv-provider.js
var import_ajv = __toESM(require_ajv(), 1);
var import_ajv_formats = __toESM(require_dist(), 1);
function createDefaultAjvInstance() {
  const ajv = new import_ajv.default({
    strict: false,
    validateFormats: true,
    validateSchema: false,
    allErrors: true
  });
  const addFormats = import_ajv_formats.default;
  addFormats(ajv);
  return ajv;
}
var AjvJsonSchemaValidator = class {
  /**
   * Create an AJV validator
   *
   * @param ajv - Optional pre-configured AJV instance. If not provided, a default instance will be created.
   *
   * @example
   * ```typescript
   * // Use default configuration (recommended for most cases)
   * import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
   * const validator = new AjvJsonSchemaValidator();
   *
   * // Or provide custom AJV instance for advanced configuration
   * import { Ajv } from 'ajv';
   * import addFormats from 'ajv-formats';
   *
   * const ajv = new Ajv({ validateFormats: true });
   * addFormats(ajv);
   * const validator = new AjvJsonSchemaValidator(ajv);
   * ```
   */
  constructor(ajv) {
    this._ajv = ajv ?? createDefaultAjvInstance();
  }
  /**
   * Create a validator for the given JSON Schema
   *
   * The validator is compiled once and can be reused multiple times.
   * If the schema has an $id, it will be cached by AJV automatically.
   *
   * @param schema - Standard JSON Schema object
   * @returns A validator function that validates input data
   */
  getValidator(schema) {
    const ajvValidator = "$id" in schema && typeof schema.$id === "string" ? this._ajv.getSchema(schema.$id) ?? this._ajv.compile(schema) : this._ajv.compile(schema);
    return (input) => {
      const valid = ajvValidator(input);
      if (valid) {
        return {
          valid: true,
          data: input,
          errorMessage: void 0
        };
      } else {
        return {
          valid: false,
          data: void 0,
          errorMessage: this._ajv.errorsText(ajvValidator.errors)
        };
      }
    };
  }
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/server.js
var ExperimentalServerTasks = class {
  constructor(_server) {
    this._server = _server;
  }
  /**
   * Sends a request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * This method provides streaming access to request processing, allowing you to
   * observe intermediate task status updates for task-augmented requests.
   *
   * @param request - The request to send
   * @param resultSchema - Zod schema for validating the result
   * @param options - Optional request options (timeout, signal, task creation params, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  requestStream(request, resultSchema, options) {
    return this._server.requestStream(request, resultSchema, options);
  }
  /**
   * Sends a sampling request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * For task-augmented requests, yields 'taskCreated' and 'taskStatus' messages
   * before the final result.
   *
   * @example
   * ```typescript
   * const stream = server.experimental.tasks.createMessageStream({
   *     messages: [{ role: 'user', content: { type: 'text', text: 'Hello' } }],
   *     maxTokens: 100
   * }, {
   *     onprogress: (progress) => {
   *         // Handle streaming tokens via progress notifications
   *         console.log('Progress:', progress.message);
   *     }
   * });
   *
   * for await (const message of stream) {
   *     switch (message.type) {
   *         case 'taskCreated':
   *             console.log('Task created:', message.task.taskId);
   *             break;
   *         case 'taskStatus':
   *             console.log('Task status:', message.task.status);
   *             break;
   *         case 'result':
   *             console.log('Final result:', message.result);
   *             break;
   *         case 'error':
   *             console.error('Error:', message.error);
   *             break;
   *     }
   * }
   * ```
   *
   * @param params - The sampling request parameters
   * @param options - Optional request options (timeout, signal, task creation params, onprogress, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  createMessageStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    if ((params.tools || params.toolChoice) && !clientCapabilities?.sampling?.tools) {
      throw new Error("Client does not support sampling tools capability.");
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    return this.requestStream({
      method: "sampling/createMessage",
      params
    }, CreateMessageResultSchema, options);
  }
  /**
   * Sends an elicitation request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * For task-augmented requests (especially URL-based elicitation), yields 'taskCreated'
   * and 'taskStatus' messages before the final result.
   *
   * @example
   * ```typescript
   * const stream = server.experimental.tasks.elicitInputStream({
   *     mode: 'url',
   *     message: 'Please authenticate',
   *     elicitationId: 'auth-123',
   *     url: 'https://example.com/auth'
   * }, {
   *     task: { ttl: 300000 } // Task-augmented for long-running auth flow
   * });
   *
   * for await (const message of stream) {
   *     switch (message.type) {
   *         case 'taskCreated':
   *             console.log('Task created:', message.task.taskId);
   *             break;
   *         case 'taskStatus':
   *             console.log('Task status:', message.task.status);
   *             break;
   *         case 'result':
   *             console.log('User action:', message.result.action);
   *             break;
   *         case 'error':
   *             console.error('Error:', message.error);
   *             break;
   *     }
   * }
   * ```
   *
   * @param params - The elicitation request parameters
   * @param options - Optional request options (timeout, signal, task creation params, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  elicitInputStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        break;
      }
      case "form": {
        if (!clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        break;
      }
    }
    const normalizedParams = mode === "form" && params.mode === void 0 ? { ...params, mode: "form" } : params;
    return this.requestStream({
      method: "elicitation/create",
      params: normalizedParams
    }, ElicitResultSchema, options);
  }
  /**
   * Gets the current status of a task.
   *
   * @param taskId - The task identifier
   * @param options - Optional request options
   * @returns The task status
   *
   * @experimental
   */
  async getTask(taskId, options) {
    return this._server.getTask({ taskId }, options);
  }
  /**
   * Retrieves the result of a completed task.
   *
   * @param taskId - The task identifier
   * @param resultSchema - Zod schema for validating the result
   * @param options - Optional request options
   * @returns The task result
   *
   * @experimental
   */
  async getTaskResult(taskId, resultSchema, options) {
    return this._server.getTaskResult({ taskId }, resultSchema, options);
  }
  /**
   * Lists tasks with optional pagination.
   *
   * @param cursor - Optional pagination cursor
   * @param options - Optional request options
   * @returns List of tasks with optional next cursor
   *
   * @experimental
   */
  async listTasks(cursor, options) {
    return this._server.listTasks(cursor ? { cursor } : void 0, options);
  }
  /**
   * Cancels a running task.
   *
   * @param taskId - The task identifier
   * @param options - Optional request options
   *
   * @experimental
   */
  async cancelTask(taskId, options) {
    return this._server.cancelTask({ taskId }, options);
  }
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/helpers.js
function assertToolsCallTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "tools/call":
      if (!requests.tools?.call) {
        throw new Error(`${entityName} does not support task creation for tools/call (required for ${method})`);
      }
      break;
    default:
      break;
  }
}
function assertClientRequestTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "sampling/createMessage":
      if (!requests.sampling?.createMessage) {
        throw new Error(`${entityName} does not support task creation for sampling/createMessage (required for ${method})`);
      }
      break;
    case "elicitation/create":
      if (!requests.elicitation?.create) {
        throw new Error(`${entityName} does not support task creation for elicitation/create (required for ${method})`);
      }
      break;
    default:
      break;
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js
var Server = class extends Protocol {
  /**
   * Initializes this server with the given name and version information.
   */
  constructor(_serverInfo, options) {
    super(options);
    this._serverInfo = _serverInfo;
    this._loggingLevels = /* @__PURE__ */ new Map();
    this.LOG_LEVEL_SEVERITY = new Map(LoggingLevelSchema.options.map((level, index) => [level, index]));
    this.isMessageIgnored = (level, sessionId) => {
      const currentLevel = this._loggingLevels.get(sessionId);
      return currentLevel ? this.LOG_LEVEL_SEVERITY.get(level) < this.LOG_LEVEL_SEVERITY.get(currentLevel) : false;
    };
    this._capabilities = options?.capabilities ?? {};
    this._instructions = options?.instructions;
    this._jsonSchemaValidator = options?.jsonSchemaValidator ?? new AjvJsonSchemaValidator();
    this.setRequestHandler(InitializeRequestSchema, (request) => this._oninitialize(request));
    this.setNotificationHandler(InitializedNotificationSchema, () => this.oninitialized?.());
    if (this._capabilities.logging) {
      this.setRequestHandler(SetLevelRequestSchema, async (request, extra) => {
        const transportSessionId = extra.sessionId || extra.requestInfo?.headers["mcp-session-id"] || void 0;
        const { level } = request.params;
        const parseResult = LoggingLevelSchema.safeParse(level);
        if (parseResult.success) {
          this._loggingLevels.set(transportSessionId, parseResult.data);
        }
        return {};
      });
    }
  }
  /**
   * Access experimental features.
   *
   * WARNING: These APIs are experimental and may change without notice.
   *
   * @experimental
   */
  get experimental() {
    if (!this._experimental) {
      this._experimental = {
        tasks: new ExperimentalServerTasks(this)
      };
    }
    return this._experimental;
  }
  /**
   * Registers new capabilities. This can only be called before connecting to a transport.
   *
   * The new capabilities will be merged with any existing capabilities previously given (e.g., at initialization).
   */
  registerCapabilities(capabilities) {
    if (this.transport) {
      throw new Error("Cannot register capabilities after connecting to transport");
    }
    this._capabilities = mergeCapabilities(this._capabilities, capabilities);
  }
  /**
   * Override request handler registration to enforce server-side validation for tools/call.
   */
  setRequestHandler(requestSchema, handler) {
    const shape = getObjectShape(requestSchema);
    const methodSchema = shape?.method;
    if (!methodSchema) {
      throw new Error("Schema is missing a method literal");
    }
    let methodValue;
    if (isZ4Schema(methodSchema)) {
      const v4Schema = methodSchema;
      const v4Def = v4Schema._zod?.def;
      methodValue = v4Def?.value ?? v4Schema.value;
    } else {
      const v3Schema = methodSchema;
      const legacyDef = v3Schema._def;
      methodValue = legacyDef?.value ?? v3Schema.value;
    }
    if (typeof methodValue !== "string") {
      throw new Error("Schema method literal must be a string");
    }
    const method = methodValue;
    if (method === "tools/call") {
      const wrappedHandler = async (request, extra) => {
        const validatedRequest = safeParse2(CallToolRequestSchema, request);
        if (!validatedRequest.success) {
          const errorMessage = validatedRequest.error instanceof Error ? validatedRequest.error.message : String(validatedRequest.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call request: ${errorMessage}`);
        }
        const { params } = validatedRequest.data;
        const result2 = await Promise.resolve(handler(request, extra));
        if (params.task) {
          const taskValidationResult = safeParse2(CreateTaskResultSchema, result2);
          if (!taskValidationResult.success) {
            const errorMessage = taskValidationResult.error instanceof Error ? taskValidationResult.error.message : String(taskValidationResult.error);
            throw new McpError(ErrorCode.InvalidParams, `Invalid task creation result: ${errorMessage}`);
          }
          return taskValidationResult.data;
        }
        const validationResult = safeParse2(CallToolResultSchema, result2);
        if (!validationResult.success) {
          const errorMessage = validationResult.error instanceof Error ? validationResult.error.message : String(validationResult.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call result: ${errorMessage}`);
        }
        return validationResult.data;
      };
      return super.setRequestHandler(requestSchema, wrappedHandler);
    }
    return super.setRequestHandler(requestSchema, handler);
  }
  assertCapabilityForMethod(method) {
    switch (method) {
      case "sampling/createMessage":
        if (!this._clientCapabilities?.sampling) {
          throw new Error(`Client does not support sampling (required for ${method})`);
        }
        break;
      case "elicitation/create":
        if (!this._clientCapabilities?.elicitation) {
          throw new Error(`Client does not support elicitation (required for ${method})`);
        }
        break;
      case "roots/list":
        if (!this._clientCapabilities?.roots) {
          throw new Error(`Client does not support listing roots (required for ${method})`);
        }
        break;
      case "ping":
        break;
    }
  }
  assertNotificationCapability(method) {
    switch (method) {
      case "notifications/message":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "notifications/resources/updated":
      case "notifications/resources/list_changed":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support notifying about resources (required for ${method})`);
        }
        break;
      case "notifications/tools/list_changed":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support notifying of tool list changes (required for ${method})`);
        }
        break;
      case "notifications/prompts/list_changed":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support notifying of prompt list changes (required for ${method})`);
        }
        break;
      case "notifications/elicitation/complete":
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error(`Client does not support URL elicitation (required for ${method})`);
        }
        break;
      case "notifications/cancelled":
        break;
      case "notifications/progress":
        break;
    }
  }
  assertRequestHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    switch (method) {
      case "completion/complete":
        if (!this._capabilities.completions) {
          throw new Error(`Server does not support completions (required for ${method})`);
        }
        break;
      case "logging/setLevel":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "prompts/get":
      case "prompts/list":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support prompts (required for ${method})`);
        }
        break;
      case "resources/list":
      case "resources/templates/list":
      case "resources/read":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support resources (required for ${method})`);
        }
        break;
      case "tools/call":
      case "tools/list":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support tools (required for ${method})`);
        }
        break;
      case "tasks/get":
      case "tasks/list":
      case "tasks/result":
      case "tasks/cancel":
        if (!this._capabilities.tasks) {
          throw new Error(`Server does not support tasks capability (required for ${method})`);
        }
        break;
      case "ping":
      case "initialize":
        break;
    }
  }
  assertTaskCapability(method) {
    assertClientRequestTaskCapability(this._clientCapabilities?.tasks?.requests, method, "Client");
  }
  assertTaskHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    assertToolsCallTaskCapability(this._capabilities.tasks?.requests, method, "Server");
  }
  async _oninitialize(request) {
    const requestedVersion = request.params.protocolVersion;
    this._clientCapabilities = request.params.capabilities;
    this._clientVersion = request.params.clientInfo;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion) ? requestedVersion : LATEST_PROTOCOL_VERSION;
    return {
      protocolVersion,
      capabilities: this.getCapabilities(),
      serverInfo: this._serverInfo,
      ...this._instructions && { instructions: this._instructions }
    };
  }
  /**
   * After initialization has completed, this will be populated with the client's reported capabilities.
   */
  getClientCapabilities() {
    return this._clientCapabilities;
  }
  /**
   * After initialization has completed, this will be populated with information about the client's name and version.
   */
  getClientVersion() {
    return this._clientVersion;
  }
  getCapabilities() {
    return this._capabilities;
  }
  async ping() {
    return this.request({ method: "ping" }, EmptyResultSchema);
  }
  // Implementation
  async createMessage(params, options) {
    if (params.tools || params.toolChoice) {
      if (!this._clientCapabilities?.sampling?.tools) {
        throw new Error("Client does not support sampling tools capability.");
      }
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    if (params.tools) {
      return this.request({ method: "sampling/createMessage", params }, CreateMessageResultWithToolsSchema, options);
    }
    return this.request({ method: "sampling/createMessage", params }, CreateMessageResultSchema, options);
  }
  /**
   * Creates an elicitation request for the given parameters.
   * For backwards compatibility, `mode` may be omitted for form requests and will default to `'form'`.
   * @param params The parameters for the elicitation request.
   * @param options Optional request options.
   * @returns The result of the elicitation request.
   */
  async elicitInput(params, options) {
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        const urlParams = params;
        return this.request({ method: "elicitation/create", params: urlParams }, ElicitResultSchema, options);
      }
      case "form": {
        if (!this._clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        const formParams = params.mode === "form" ? params : { ...params, mode: "form" };
        const result2 = await this.request({ method: "elicitation/create", params: formParams }, ElicitResultSchema, options);
        if (result2.action === "accept" && result2.content && formParams.requestedSchema) {
          try {
            const validator = this._jsonSchemaValidator.getValidator(formParams.requestedSchema);
            const validationResult = validator(result2.content);
            if (!validationResult.valid) {
              throw new McpError(ErrorCode.InvalidParams, `Elicitation response content does not match requested schema: ${validationResult.errorMessage}`);
            }
          } catch (error2) {
            if (error2 instanceof McpError) {
              throw error2;
            }
            throw new McpError(ErrorCode.InternalError, `Error validating elicitation response: ${error2 instanceof Error ? error2.message : String(error2)}`);
          }
        }
        return result2;
      }
    }
  }
  /**
   * Creates a reusable callback that, when invoked, will send a `notifications/elicitation/complete`
   * notification for the specified elicitation ID.
   *
   * @param elicitationId The ID of the elicitation to mark as complete.
   * @param options Optional notification options. Useful when the completion notification should be related to a prior request.
   * @returns A function that emits the completion notification when awaited.
   */
  createElicitationCompletionNotifier(elicitationId, options) {
    if (!this._clientCapabilities?.elicitation?.url) {
      throw new Error("Client does not support URL elicitation (required for notifications/elicitation/complete)");
    }
    return () => this.notification({
      method: "notifications/elicitation/complete",
      params: {
        elicitationId
      }
    }, options);
  }
  async listRoots(params, options) {
    return this.request({ method: "roots/list", params }, ListRootsResultSchema, options);
  }
  /**
   * Sends a logging message to the client, if connected.
   * Note: You only need to send the parameters object, not the entire JSON RPC message
   * @see LoggingMessageNotification
   * @param params
   * @param sessionId optional for stateless and backward compatibility
   */
  async sendLoggingMessage(params, sessionId) {
    if (this._capabilities.logging) {
      if (!this.isMessageIgnored(params.level, sessionId)) {
        return this.notification({ method: "notifications/message", params });
      }
    }
  }
  async sendResourceUpdated(params) {
    return this.notification({
      method: "notifications/resources/updated",
      params
    });
  }
  async sendResourceListChanged() {
    return this.notification({
      method: "notifications/resources/list_changed"
    });
  }
  async sendToolListChanged() {
    return this.notification({ method: "notifications/tools/list_changed" });
  }
  async sendPromptListChanged() {
    return this.notification({ method: "notifications/prompts/list_changed" });
  }
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
import process3 from "node:process";

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/stdio.js
var ReadBuffer = class {
  append(chunk) {
    this._buffer = this._buffer ? Buffer.concat([this._buffer, chunk]) : chunk;
  }
  readMessage() {
    if (!this._buffer) {
      return null;
    }
    const index = this._buffer.indexOf("\n");
    if (index === -1) {
      return null;
    }
    const line = this._buffer.toString("utf8", 0, index).replace(/\r$/, "");
    this._buffer = this._buffer.subarray(index + 1);
    return deserializeMessage(line);
  }
  clear() {
    this._buffer = void 0;
  }
};
function deserializeMessage(line) {
  return JSONRPCMessageSchema.parse(JSON.parse(line));
}
function serializeMessage(message) {
  return JSON.stringify(message) + "\n";
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
var StdioServerTransport = class {
  constructor(_stdin = process3.stdin, _stdout = process3.stdout) {
    this._stdin = _stdin;
    this._stdout = _stdout;
    this._readBuffer = new ReadBuffer();
    this._started = false;
    this._ondata = (chunk) => {
      this._readBuffer.append(chunk);
      this.processReadBuffer();
    };
    this._onerror = (error2) => {
      this.onerror?.(error2);
    };
  }
  /**
   * Starts listening for messages on stdin.
   */
  async start() {
    if (this._started) {
      throw new Error("StdioServerTransport already started! If using Server class, note that connect() calls start() automatically.");
    }
    this._started = true;
    this._stdin.on("data", this._ondata);
    this._stdin.on("error", this._onerror);
  }
  processReadBuffer() {
    while (true) {
      try {
        const message = this._readBuffer.readMessage();
        if (message === null) {
          break;
        }
        this.onmessage?.(message);
      } catch (error2) {
        this.onerror?.(error2);
      }
    }
  }
  async close() {
    this._stdin.off("data", this._ondata);
    this._stdin.off("error", this._onerror);
    const remainingDataListeners = this._stdin.listenerCount("data");
    if (remainingDataListeners === 0) {
      this._stdin.pause();
    }
    this._readBuffer.clear();
    this.onclose?.();
  }
  send(message) {
    return new Promise((resolve11) => {
      const json = serializeMessage(message);
      if (this._stdout.write(json)) {
        resolve11();
      } else {
        this._stdout.once("drain", resolve11);
      }
    });
  }
};

// src/kernel/projectIdentity.ts
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// src/kernel/constants.ts
var KERNEL_SCHEMA_VERSION = "kernel.v1";
var MAX_GENE_STATEMENT_BYTES = 512;
var MAX_SEMANTIC_KEY_BYTES = 128;
var MAX_EVENT_PAYLOAD_BYTES = 65536;
var MAX_ARRAY_ITEMS = 64;
var LOCK_LEASE_MS = 15e3;
var LEDGER_SEGMENT_EVENT_LIMIT = 1e4;

// src/kernel/projectIdentity.ts
var MARKER_RELATIVE_PATH = join(".codedna", "project.json");
var AGENTS_FILENAME = "AGENTS.md";
var IDENTITY_LOCK_FILENAME = ".codedna-project-identity.lock";
var IDENTITY_RECOVERY_GATE_FILENAME = `${IDENTITY_LOCK_FILENAME}.recovery`;
var IDENTITY_RECOVERY_GATE_OWNER_PREFIX = ".owner.";
var IDENTITY_LOCK_WAIT_MS = 2e3;
var IDENTITY_LOCK_STALE_MS = 3e4;
var IDENTITY_LOCK_RETRY_MS = 10;
var INHERITANCE_START = "<!-- codedna:inheritance:start -->";
var INHERITANCE_END = "<!-- codedna:inheritance:end -->";
var RFC_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var INHERITANCE_BLOCK = `<!-- codedna:inheritance:start -->
For substantive implementation in this project, call codedna_express_genes once before editing. Skip questions and trivial text-only changes. Do not call other CodeDNA tools unless explicitly requested.
<!-- codedna:inheritance:end -->`;
function resolveKernelDataRoot(env, home) {
  if (env.CODEDNA_DATA_DIR) return resolve(env.CODEDNA_DATA_DIR);
  const local = env.LOCALAPPDATA || join(home, "AppData", "Local");
  return join(local, "CodeDNA", "kernel");
}
function projectStorageRoot(dataRoot, projectId) {
  return join(resolve(dataRoot), "projects", projectId);
}
async function readProjectMarker(projectRoot2) {
  const target = markerPath(projectRoot2);
  let raw;
  try {
    raw = await readFile(target, "utf8");
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return null;
    throw new Error(`Failed to read project marker ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error2) {
    throw new Error(`Invalid project marker ${target}: malformed JSON.`, { cause: error2 });
  }
  return validateProjectMarker(parsed, target);
}
async function initializeProjectIdentity(input, deps = {}) {
  const projectRoot2 = resolve(input.project_root);
  const fileOperations = resolveFileOperations(deps);
  return withIdentityLock(projectRoot2, fileOperations, async () => {
    const existing = await readProjectMarker(projectRoot2);
    const continuousInheritance = input.continuous_inheritance ?? existing?.continuous_inheritance ?? false;
    const agentsUpdate = await prepareAgentsUpdate(projectRoot2, continuousInheritance);
    let marker;
    if (existing) {
      marker = existing.continuous_inheritance === continuousInheritance ? existing : { ...existing, continuous_inheritance: continuousInheritance };
    } else {
      marker = validateProjectMarker({
        schema_version: KERNEL_SCHEMA_VERSION,
        project_id: (deps.random_uuid ?? randomUUID)(),
        continuous_inheritance: continuousInheritance,
        created_at: (deps.now ?? (() => (/* @__PURE__ */ new Date()).toISOString()))()
      }, markerPath(projectRoot2));
    }
    await applyIdentityUpdate(
      projectRoot2,
      marker,
      !existing || marker !== existing,
      existing === null,
      agentsUpdate,
      fileOperations
    );
    return marker;
  });
}
function markerPath(projectRoot2) {
  return join(resolve(projectRoot2), MARKER_RELATIVE_PATH);
}
function validateProjectMarker(value, target) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid project marker ${target}: expected an object.`);
  }
  const marker = value;
  if (marker.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new Error(`Invalid project marker ${target}: schema_version must be ${KERNEL_SCHEMA_VERSION}.`);
  }
  if (typeof marker.project_id !== "string" || !RFC_UUID_PATTERN.test(marker.project_id)) {
    throw new Error(`Invalid project marker ${target}: project_id must be an RFC-style UUID.`);
  }
  if (typeof marker.continuous_inheritance !== "boolean") {
    throw new Error(`Invalid project marker ${target}: continuous_inheritance must be boolean.`);
  }
  if (typeof marker.created_at !== "string" || marker.created_at.length === 0) {
    throw new Error(`Invalid project marker ${target}: created_at must be a nonempty string.`);
  }
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: marker.project_id,
    continuous_inheritance: marker.continuous_inheritance,
    created_at: marker.created_at
  };
}
async function writeProjectMarker(projectRoot2, marker, createDirectory, fileOperations) {
  const target = markerPath(projectRoot2);
  const directory = dirname(target);
  if (createDirectory) {
    await mkdir(directory, { recursive: true });
  }
  await writeAtomicFile(
    target,
    Buffer.from(`${JSON.stringify(marker, null, 2)}
`, "utf8"),
    `project marker ${target}`,
    fileOperations
  );
}
async function prepareAgentsUpdate(projectRoot2, enabled) {
  const target = join(projectRoot2, AGENTS_FILENAME);
  let content;
  try {
    content = await readFile(target);
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) {
      content = null;
    } else {
      throw new Error(`Failed to read ${target}: ${messageFrom(error2)}`, { cause: error2 });
    }
  }
  if (content === null) {
    return enabled ? { path: target, content: Buffer.from(INHERITANCE_BLOCK, "utf8"), prior: { exists: false } } : null;
  }
  const managedRange = locateManagedRange(content, target);
  let nextContent;
  if (managedRange) {
    nextContent = enabled ? Buffer.concat([
      content.subarray(0, managedRange.start),
      Buffer.from(INHERITANCE_BLOCK, "utf8"),
      content.subarray(managedRange.end)
    ]) : Buffer.concat([content.subarray(0, managedRange.start), content.subarray(managedRange.end)]);
  } else {
    nextContent = enabled ? Buffer.concat([content, Buffer.from(INHERITANCE_BLOCK, "utf8")]) : content;
  }
  return nextContent.equals(content) ? null : { path: target, content: nextContent, prior: { exists: true, content } };
}
function locateManagedRange(content, target) {
  const startDelimiter = Buffer.from(INHERITANCE_START, "utf8");
  const endDelimiter = Buffer.from(INHERITANCE_END, "utf8");
  const starts = indexesOf(content, startDelimiter);
  const ends = indexesOf(content, endDelimiter);
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1 || starts[0] >= ends[0]) {
    throw new Error(`Cannot update ${target}: malformed or duplicate managed inheritance delimiters.`);
  }
  return { start: starts[0], end: ends[0] + endDelimiter.length };
}
function indexesOf(content, needle) {
  const indexes = [];
  let offset = 0;
  while (offset <= content.length - needle.length) {
    const index = content.indexOf(needle, offset);
    if (index === -1) break;
    indexes.push(index);
    offset = index + needle.length;
  }
  return indexes;
}
async function applyIdentityUpdate(projectRoot2, marker, markerNeedsWrite, createMarkerDirectory, agentsUpdate, fileOperations) {
  if (agentsUpdate) {
    await writeAgentsUpdate(agentsUpdate, fileOperations);
  }
  if (!markerNeedsWrite) return;
  try {
    await writeProjectMarker(projectRoot2, marker, createMarkerDirectory, fileOperations);
  } catch (markerError) {
    if (!agentsUpdate) throw markerError;
    try {
      await rollbackAgentsUpdate(agentsUpdate, fileOperations);
    } catch (rollbackError) {
      throw new Error(
        `${messageFrom(markerError)}; AGENTS rollback failed: ${messageFrom(rollbackError)}`,
        { cause: markerError }
      );
    }
    throw markerError;
  }
}
async function writeAgentsUpdate(update, fileOperations) {
  await writeAtomicFile(update.path, update.content, update.path, fileOperations);
}
async function rollbackAgentsUpdate(update, fileOperations) {
  if (update.prior.exists) {
    await writeAtomicFile(update.path, update.prior.content, update.path, fileOperations);
    return;
  }
  try {
    await rm(update.path, { force: true });
  } catch (error2) {
    throw new Error(`Failed to remove ${update.path}: ${messageFrom(error2)}`, { cause: error2 });
  }
}
async function writeAtomicFile(target, content, subject, fileOperations) {
  const temporary = join(dirname(target), `.${basename(target)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, content, { flag: "wx" });
    await fileOperations.rename(temporary, target);
  } catch (error2) {
    try {
      await rm(temporary, { force: true });
    } catch (cleanupError) {
      throw new Error(
        `Failed to write ${subject}: ${messageFrom(error2)}; temporary cleanup failed: ${messageFrom(cleanupError)}`,
        { cause: error2 }
      );
    }
    throw new Error(`Failed to write ${subject}: ${messageFrom(error2)}`, { cause: error2 });
  }
}
function resolveFileOperations(deps) {
  return {
    rename: deps.file_operations?.rename ?? rename
  };
}
async function withIdentityLock(projectRoot2, fileOperations, action) {
  const lock = await acquireIdentityLock(projectRoot2, fileOperations);
  let operationError;
  try {
    return await action();
  } catch (error2) {
    operationError = error2;
    throw error2;
  } finally {
    try {
      await releaseIdentityLock(lock);
    } catch (cleanupError) {
      if (operationError) {
        throw new Error(
          `${messageFrom(operationError)}; identity lock cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: operationError }
        );
      }
      throw cleanupError;
    }
  }
}
async function acquireIdentityLock(projectRoot2, fileOperations) {
  const target = join(projectRoot2, IDENTITY_LOCK_FILENAME);
  const token = randomUUID();
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  const content = JSON.stringify({ token, pid: process.pid, acquired_at: (/* @__PURE__ */ new Date()).toISOString() });
  while (true) {
    const lock = await tryCreateIdentityLock(target, token, content);
    if (lock) return lock;
    const recovered = await recoverStaleIdentityLock(
      projectRoot2,
      target,
      token,
      content,
      deadline,
      fileOperations
    );
    if (recovered) return recovered;
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new Error(`Timed out waiting for project identity lock ${target}.`);
    }
    await delay(Math.min(IDENTITY_LOCK_RETRY_MS, remaining));
  }
}
async function tryCreateIdentityLock(target, token, content) {
  try {
    await writeFile(target, content, { encoding: "utf8", flag: "wx" });
    return { path: target, token };
  } catch (error2) {
    if (isIdentityContentionError(error2)) return null;
    throw new Error(`Failed to acquire project identity lock ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
}
async function recoverStaleIdentityLock(projectRoot2, target, token, content, deadline, fileOperations) {
  const gate = await acquireIdentityRecoveryGate(projectRoot2, deadline, fileOperations);
  if (!gate) return null;
  let recoveryError;
  try {
    while (Date.now() <= deadline) {
      const observed = await inspectIdentityLock(target);
      if (observed.state === "missing") {
        return await tryCreateIdentityLock(target, token, content);
      }
      if (observed.state === "active") return null;
      if (observed.state === "retry") {
        if (!await delayBeforeDeadline(deadline)) return null;
        continue;
      }
      const current = await inspectIdentityLock(target);
      if (current.state === "missing") {
        return await tryCreateIdentityLock(target, token, content);
      }
      if (current.state === "active") return null;
      if (current.state === "retry") {
        if (!await delayBeforeDeadline(deadline)) return null;
        continue;
      }
      if (!sameStaleLock(observed, current)) continue;
      try {
        await rm(target);
      } catch (error2) {
        if (isNodeError(error2, "ENOENT")) {
          return await tryCreateIdentityLock(target, token, content);
        }
        if (isTransientWindowsContention(error2)) {
          if (!await delayBeforeDeadline(deadline)) return null;
          continue;
        }
        throw new Error(`Failed to recover stale project identity lock ${target}: ${messageFrom(error2)}`, {
          cause: error2
        });
      }
      return await tryCreateIdentityLock(target, token, content);
    }
    return null;
  } catch (error2) {
    recoveryError = error2;
    throw error2;
  } finally {
    try {
      await releaseIdentityRecoveryGate(gate);
    } catch (cleanupError) {
      if (recoveryError) {
        throw new Error(
          `${messageFrom(recoveryError)}; identity recovery gate cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: recoveryError }
        );
      }
      throw cleanupError;
    }
  }
}
async function inspectIdentityLock(target) {
  let before;
  try {
    before = snapshotLockFile(await stat(target));
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error2)) return { state: "retry" };
    throw new Error(`Failed to inspect project identity lock ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  if (Date.now() - before.mtimeMs < IDENTITY_LOCK_STALE_MS) return { state: "active" };
  let content;
  try {
    content = await readFile(target, "utf8");
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error2)) return { state: "retry" };
    throw new Error(`Failed to read project identity lock ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  let after;
  try {
    after = snapshotLockFile(await stat(target));
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error2)) return { state: "retry" };
    throw new Error(`Failed to inspect project identity lock ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  if (!sameLockSnapshot(before, after)) return { state: "retry" };
  if (Date.now() - after.mtimeMs < IDENTITY_LOCK_STALE_MS) return { state: "active" };
  return lockOwnerIsAlive(content) ? { state: "active" } : { state: "stale", content, snapshot: after };
}
async function acquireIdentityRecoveryGate(projectRoot2, deadline, fileOperations) {
  const target = join(projectRoot2, IDENTITY_RECOVERY_GATE_FILENAME);
  const token = randomUUID();
  const ownerFilename = `${IDENTITY_RECOVERY_GATE_OWNER_PREFIX}${token}`;
  const content = JSON.stringify({ token, pid: process.pid, acquired_at: (/* @__PURE__ */ new Date()).toISOString() });
  while (Date.now() <= deadline) {
    let targetMetadata;
    try {
      targetMetadata = await lstatLockPathOrNull(target);
    } catch (error2) {
      if (isTransientWindowsContention(error2)) {
        return null;
      } else {
        throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error2)}`, {
          cause: error2
        });
      }
    }
    if (targetMetadata) {
      if (!targetMetadata.isDirectory || targetMetadata.isSymbolicLink) {
        throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
      }
      if (await recoverStaleIdentityRecoveryGate(projectRoot2, target, deadline)) continue;
      return null;
    }
    const stagingPath = join(
      projectRoot2,
      `${IDENTITY_RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
    );
    const stagingOwnerPath = join(stagingPath, ownerFilename);
    try {
      await mkdir(stagingPath);
    } catch (error2) {
      if (isNodeError(error2, "EEXIST")) continue;
      if (isTransientWindowsContention(error2)) return null;
      throw new Error(`Failed to stage identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
    }
    try {
      await writeFile(stagingOwnerPath, content, { encoding: "utf8", flag: "wx" });
    } catch (error2) {
      try {
        await cleanupIdentityRecoveryGateStaging(stagingPath, stagingOwnerPath, deadline);
      } catch (cleanupError) {
        throw new Error(
          `Failed to initialize identity recovery gate ${target}: ${messageFrom(error2)}; staging cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: error2 }
        );
      }
      throw new Error(`Failed to initialize identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
    }
    try {
      await fileOperations.rename(stagingPath, target);
      return { path: target, ownerPath: join(target, ownerFilename), token };
    } catch (error2) {
      try {
        await cleanupIdentityRecoveryGateStaging(stagingPath, stagingOwnerPath, deadline);
      } catch (cleanupError) {
        throw new Error(
          `Failed to publish identity recovery gate ${target}: ${messageFrom(error2)}; staging cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: error2 }
        );
      }
      if (isIdentityRecoveryGateContentionError(error2)) {
        if (await recoverStaleIdentityRecoveryGate(projectRoot2, target, deadline)) continue;
        return null;
      }
      throw new Error(`Failed to publish identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
    }
  }
  return null;
}
async function recoverStaleIdentityRecoveryGate(projectRoot2, target, deadline) {
  let observed;
  try {
    observed = await lstatLockPathOrNull(target);
  } catch (error2) {
    if (isTransientWindowsContention(error2)) return false;
    throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  if (!observed) return true;
  if (!observed.isDirectory || observed.isSymbolicLink) {
    throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
  }
  if (Date.now() - observed.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS) return false;
  let entries;
  try {
    entries = await readdir(target);
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return true;
    if (isTransientWindowsContention(error2)) return false;
    throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  if (entries.length === 0) {
    let current2;
    try {
      current2 = await lstatLockPathOrNull(target);
    } catch (error2) {
      if (isTransientWindowsContention(error2)) return false;
      throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
    }
    if (!current2) return true;
    if (!current2.isDirectory || current2.isSymbolicLink) {
      throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
    }
    if (!sameLockSnapshot(observed.snapshot, current2.snapshot) || Date.now() - current2.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS) return false;
    return claimAndRemoveIdentityRecoveryGate(projectRoot2, target, observed, null, deadline);
  }
  if (entries.length !== 1 || !entries[0].startsWith(IDENTITY_RECOVERY_GATE_OWNER_PREFIX)) {
    throw new Error(`Invalid identity recovery gate ${target}: unexpected recovery artifacts.`);
  }
  const ownerPath = join(target, entries[0]);
  const ownerBefore = await lstatLockPathOrNull(ownerPath);
  if (!ownerBefore) return true;
  if (!ownerBefore.isFile || ownerBefore.isSymbolicLink) {
    throw new Error(`Unsafe identity recovery gate owner ${ownerPath}: symbolic links and non-files are forbidden.`);
  }
  let owner;
  try {
    owner = await readFile(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return true;
    if (isTransientWindowsContention(error2)) return false;
    throw new Error(`Failed to read identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  const ownerAfter = await lstatLockPathOrNull(ownerPath);
  if (!ownerAfter || !sameLockSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return false;
  if (lockOwnerIsAlive(owner)) return false;
  let currentEntries;
  let currentOwner;
  let current;
  let currentOwnerMetadata;
  try {
    current = await lstatLockPathOrNull(target);
    currentOwnerMetadata = await lstatLockPathOrNull(ownerPath);
    currentEntries = await readdir(target);
    currentOwner = await readFile(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return true;
    if (isTransientWindowsContention(error2)) return false;
    throw new Error(`Failed to revalidate identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  if (!current || !currentOwnerMetadata || !current.isDirectory || current.isSymbolicLink || !currentOwnerMetadata.isFile || currentOwnerMetadata.isSymbolicLink || !sameLockSnapshot(observed.snapshot, current.snapshot) || !sameLockSnapshot(ownerAfter.snapshot, currentOwnerMetadata.snapshot) || Date.now() - current.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS || currentEntries.length !== 1 || currentEntries[0] !== entries[0] || currentOwner !== owner || lockOwnerIsAlive(currentOwner)) {
    return false;
  }
  return claimAndRemoveIdentityRecoveryGate(projectRoot2, target, observed, {
    filename: entries[0],
    metadata: ownerAfter,
    content: owner
  }, deadline);
}
async function claimAndRemoveIdentityRecoveryGate(projectRoot2, target, observed, owner, deadline) {
  const claimed = join(
    projectRoot2,
    `${IDENTITY_RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
  );
  try {
    await rename(target, claimed);
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return true;
    if (isTransientWindowsContention(error2)) return false;
    throw new Error(`Failed to claim identity recovery gate ${target}: ${messageFrom(error2)}`, { cause: error2 });
  }
  const claimedMetadata = await lstatLockPathOrNull(claimed);
  if (!claimedMetadata || !claimedMetadata.isDirectory || claimedMetadata.isSymbolicLink || !sameLockIdentity(observed.snapshot, claimedMetadata.snapshot)) return false;
  const claimedEntries = (await readdir(claimed)).sort();
  if (owner === null) {
    if (claimedEntries.length !== 0) return false;
  } else {
    if (claimedEntries.length !== 1 || claimedEntries[0] !== owner.filename) return false;
    const claimedOwnerPath = join(claimed, owner.filename);
    const claimedOwner = await lstatLockPathOrNull(claimedOwnerPath);
    if (!claimedOwner || !claimedOwner.isFile || claimedOwner.isSymbolicLink || !sameLockIdentity(owner.metadata.snapshot, claimedOwner.snapshot) || await readFile(claimedOwnerPath, "utf8") !== owner.content) return false;
    if (!await removeIdentityRecoveryFile(claimedOwnerPath, deadline)) return false;
  }
  return removeIdentityRecoveryDirectory(claimed, deadline);
}
async function lstatLockPathOrNull(path) {
  try {
    const metadata = await lstat(path);
    return {
      snapshot: snapshotLockFile(metadata),
      isDirectory: metadata.isDirectory(),
      isFile: metadata.isFile(),
      isSymbolicLink: metadata.isSymbolicLink()
    };
  } catch (error2) {
    if (isNodeError(error2, "ENOENT")) return null;
    throw error2;
  }
}
async function removeIdentityRecoveryFile(path, deadline) {
  while (true) {
    try {
      await rm(path);
      return true;
    } catch (error2) {
      if (isNodeError(error2, "ENOENT")) return true;
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      if (isTransientWindowsContention(error2)) return false;
      throw error2;
    }
  }
}
async function removeIdentityRecoveryDirectory(path, deadline) {
  while (true) {
    try {
      await rmdir(path);
      return true;
    } catch (error2) {
      if (isNodeError(error2, "ENOENT")) return true;
      if (isNodeError(error2, "ENOTEMPTY")) return false;
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      if (isTransientWindowsContention(error2)) return false;
      throw error2;
    }
  }
}
async function cleanupIdentityRecoveryGateStaging(stagingPath, ownerPath, deadline) {
  while (true) {
    try {
      await rm(ownerPath, { force: true });
      break;
    } catch (error2) {
      if (!isTransientWindowsContention(error2) || !await delayBeforeDeadline(deadline)) throw error2;
    }
  }
  while (true) {
    try {
      await rmdir(stagingPath);
      return;
    } catch (error2) {
      if (isNodeError(error2, "ENOENT")) return;
      if (!isTransientWindowsContention(error2) || !await delayBeforeDeadline(deadline)) throw error2;
    }
  }
}
async function releaseIdentityRecoveryGate(gate) {
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  while (true) {
    let content;
    try {
      content = await readFile(gate.ownerPath, "utf8");
    } catch (error2) {
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to read identity recovery gate ${gate.path} during cleanup: ${messageFrom(error2)}`, {
        cause: error2
      });
    }
    let token;
    try {
      token = JSON.parse(content).token;
    } catch (error2) {
      throw new Error(`Invalid identity recovery gate ${gate.path} during cleanup.`, { cause: error2 });
    }
    if (token !== gate.token) {
      throw new Error(`Identity recovery gate ownership changed before cleanup at ${gate.path}.`);
    }
    try {
      await rm(gate.ownerPath);
      break;
    } catch (error2) {
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean identity recovery gate owner ${gate.path}: ${messageFrom(error2)}`, {
        cause: error2
      });
    }
  }
  while (true) {
    try {
      await rmdir(gate.path);
      return;
    } catch (error2) {
      if (isNodeError(error2, "ENOENT")) return;
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean identity recovery gate ${gate.path}: ${messageFrom(error2)}`, { cause: error2 });
    }
  }
}
function snapshotLockFile(value) {
  return {
    birthtimeMs: value.birthtimeMs,
    ctimeMs: value.ctimeMs,
    dev: value.dev,
    ino: value.ino,
    mtimeMs: value.mtimeMs,
    size: value.size
  };
}
function sameStaleLock(left, right) {
  return left.content === right.content && sameLockSnapshot(left.snapshot, right.snapshot);
}
function sameLockSnapshot(left, right) {
  return left.birthtimeMs === right.birthtimeMs && left.ctimeMs === right.ctimeMs && left.dev === right.dev && left.ino === right.ino && left.mtimeMs === right.mtimeMs && left.size === right.size;
}
function sameLockIdentity(left, right) {
  return left.birthtimeMs === right.birthtimeMs && left.dev === right.dev && left.ino === right.ino;
}
async function delayBeforeDeadline(deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return false;
  await delay(Math.min(IDENTITY_LOCK_RETRY_MS, remaining));
  return true;
}
function lockOwnerIsAlive(content) {
  let pid;
  try {
    pid = JSON.parse(content).pid;
  } catch {
    return false;
  }
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error2) {
    return !isNodeError(error2, "ESRCH");
  }
}
async function releaseIdentityLock(lock) {
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  while (true) {
    let content;
    try {
      content = await readFile(lock.path, "utf8");
    } catch (error2) {
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to read project identity lock ${lock.path} during cleanup: ${messageFrom(error2)}`, {
        cause: error2
      });
    }
    let token;
    try {
      token = JSON.parse(content).token;
    } catch (error2) {
      throw new Error(`Invalid project identity lock ${lock.path} during cleanup.`, { cause: error2 });
    }
    if (token !== lock.token) {
      throw new Error(`Project identity lock ownership changed before cleanup at ${lock.path}.`);
    }
    try {
      await rm(lock.path);
      return;
    } catch (error2) {
      if (isTransientWindowsContention(error2) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean project identity lock ${lock.path}: ${messageFrom(error2)}`, { cause: error2 });
    }
  }
}
function isIdentityContentionError(error2) {
  return isNodeError(error2, "EEXIST") || isTransientWindowsContention(error2);
}
function isIdentityRecoveryGateContentionError(error2) {
  return isIdentityContentionError(error2) || isNodeError(error2, "ENOTEMPTY");
}
function isTransientWindowsContention(error2) {
  return process.platform === "win32" && ["EACCES", "EBUSY", "EPERM"].includes(error2?.code ?? "");
}
function isNodeError(error2, code) {
  return error2?.code === code;
}
function messageFrom(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}

// src/kernel/mutationService.ts
import { randomUUID as randomUUID7 } from "node:crypto";

// src/kernel/canonicalJson.ts
import { createHash } from "node:crypto";
function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Canonical JSON rejects non-finite numbers.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => typeof key === "symbol")) {
      throw new Error("Canonical JSON rejects symbol properties.");
    }
    for (const key of ownKeys) {
      if (key === "length") continue;
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= value.length || String(index) !== key) {
        throw new Error("Canonical JSON rejects custom array properties.");
      }
    }
    const items = [];
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor) {
        throw new Error("Canonical JSON rejects sparse arrays.");
      }
      if (!("value" in descriptor)) {
        throw new Error("Canonical JSON rejects accessor properties.");
      }
      items.push(canonicalJson(descriptor.value));
    }
    return `[${items.join(",")}]`;
  }
  if (typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("Canonical JSON rejects non-plain objects.");
    }
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => typeof key === "symbol")) {
      throw new Error("Canonical JSON rejects symbol properties.");
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const entries = ownKeys.sort().map((key) => {
      const descriptor = descriptors[key];
      if (!descriptor.enumerable) {
        throw new Error("Canonical JSON rejects non-enumerable properties.");
      }
      if (!("value" in descriptor)) {
        throw new Error("Canonical JSON rejects accessor properties.");
      }
      return `${JSON.stringify(key)}:${canonicalJson(descriptor.value)}`;
    });
    return `{${entries.join(",")}}`;
  }
  throw new Error(`Canonical JSON rejects ${typeof value}.`);
}
function sha256Canonical(value) {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

// src/kernel/ledger.ts
import { randomUUID as randomUUID6 } from "node:crypto";
import {
  link,
  mkdir as mkdir6,
  open as open5,
  readFile as readFile6,
  readdir as readdir4,
  rename as rename6,
  rm as rm6
} from "node:fs/promises";
import { basename as basename4, isAbsolute as isAbsolute5, relative as relative5, resolve as resolve6, sep as sep5 } from "node:path";

// src/kernel/erasureAuthorization.ts
var HASH_PATTERN = /^[0-9a-f]{64}$/;
var DECISION_EVENT_OUTCOMES = /* @__PURE__ */ new Map([
  ["mutation_accepted", "accepted"],
  ["mutation_rejected", "rejected"],
  ["mutation_superseded", "superseded"],
  ["mutation_revoked", "revoked"]
]);
async function authorizeErasurePayload(input) {
  const payload = requiredRecord(input.payload, "payload");
  const proposalId = requiredString(payload.proposal_id, "proposal_id");
  const proposalHash = requiredHash(payload.proposal_hash, "proposal_hash");
  const geneId = requiredString(payload.gene_id, "gene_id");
  const semanticKey2 = requiredString(payload.semantic_key, "semantic_key");
  const directHashes = hashArray(payload.erased_payload_hashes, "erased_payload_hashes");
  const tombstone = requiredRecord(payload.tombstone, "tombstone");
  const terminals = parseDecisionTerminals(tombstone.decision_terminals);
  const history = input.events.filter((event) => event.sequence < input.erasure_sequence);
  const eraseProposalEvent = await findEraseProposal(
    history,
    input.project_id,
    proposalId,
    proposalHash,
    geneId,
    semanticKey2,
    input.load_payload
  );
  if (directHashes.includes(eraseProposalEvent.payload_hash)) {
    throw new Error("ERASURE_AUTHORIZATION_ERASE_PROPOSAL_INCLUDED");
  }
  await assertNoLegacyTargetDecisions(
    history,
    input.project_id,
    geneId,
    semanticKey2,
    input.load_payload
  );
  const expectedDecisions = history.filter((event) => {
    const binding = event.decision_binding;
    return event.project_id === input.project_id && binding?.gene_id === geneId && binding.semantic_key === semanticKey2 && DECISION_EVENT_OUTCOMES.has(event.event_type);
  });
  if (expectedDecisions.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_BOUNDS:${expectedDecisions.length}`);
  }
  if (terminals.length !== expectedDecisions.length) {
    throw new Error(
      `ERASURE_AUTHORIZATION_TERMINAL_SET_MISMATCH:${terminals.length}:${expectedDecisions.length}`
    );
  }
  const terminalsByDecision = new Map(
    terminals.map((terminal) => [terminal.decision_event_id, terminal])
  );
  const terminalHashes = /* @__PURE__ */ new Set();
  let hasEstablishmentTerminal = false;
  for (const decisionEvent of expectedDecisions) {
    const terminal = terminalsByDecision.get(decisionEvent.event_id);
    if (!terminal) {
      throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_MISSING:${decisionEvent.event_id}`);
    }
    const binding = requiredDecisionBinding(decisionEvent);
    const eventOutcome = DECISION_EVENT_OUTCOMES.get(decisionEvent.event_type);
    if (terminal.proposal_id !== binding.proposal_id || terminal.proposal_hash !== binding.proposal_hash || terminal.action !== binding.action || terminal.outcome !== binding.outcome || terminal.outcome !== eventOutcome || terminal.decision_event_id !== binding.decision_event_id || terminal.decision_payload_hash !== decisionEvent.payload_hash || terminal.gene_id !== geneId) {
      throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_MISMATCH:${decisionEvent.event_id}`);
    }
    assertOutcomeAction(terminal.action, terminal.outcome, terminal.proposal_id);
    const proposalEvent = history.find((event) => event.event_id === terminal.proposal_event_id);
    if (!proposalEvent || proposalEvent.event_type !== "mutation_proposed" || proposalEvent.project_id !== input.project_id || proposalEvent.sequence >= decisionEvent.sequence || proposalEvent.payload_hash !== terminal.proposal_payload_hash) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_EVENT_MISMATCH:${terminal.proposal_id}`);
    }
    const terminalProposal = await assertTerminalProposal(
      proposalEvent,
      terminal,
      geneId,
      semanticKey2,
      input.load_payload,
      input.allow_missing_authorized_payloads ?? false
    );
    await assertTerminalDecisionPayload(
      decisionEvent,
      terminal,
      terminalProposal,
      geneId,
      semanticKey2,
      input.load_payload,
      input.allow_missing_authorized_payloads ?? false
    );
    terminalHashes.add(terminal.proposal_payload_hash);
    terminalHashes.add(terminal.decision_payload_hash);
    hasEstablishmentTerminal ||= terminal.action === "introduce" && terminal.outcome === "accepted" || terminal.action === "supersede" && terminal.outcome === "superseded";
  }
  if (directHashes.length !== 0) {
    throw new Error(`ERASURE_AUTHORIZATION_DIRECT_SET_MISMATCH:${directHashes.length}:0`);
  }
  const allHashes = [...terminalHashes].sort();
  if (allHashes.length === 0) {
    throw new Error("ERASURE_AUTHORIZATION_EMPTY_CLOSURE");
  }
  if (!hasEstablishmentTerminal) {
    throw new Error(`ERASURE_AUTHORIZATION_ESTABLISHMENT_MISSING:${geneId}`);
  }
  return {
    proposal_id: proposalId,
    proposal_hash: proposalHash,
    gene_id: geneId,
    semantic_key: semanticKey2,
    direct_payload_hashes: directHashes,
    decision_terminals: terminals,
    erased_payload_hashes: allHashes,
    has_establishment_terminal: hasEstablishmentTerminal
  };
}
async function assertNoLegacyTargetDecisions(events, projectId, geneId, semanticKey2, loadPayload) {
  for (const event of events) {
    if (event.project_id !== projectId || !DECISION_EVENT_OUTCOMES.has(event.event_type) || event.decision_binding?.gene_id !== void 0 && event.decision_binding.semantic_key !== void 0) {
      continue;
    }
    const identity = await legacyDecisionIdentity(events, event, loadPayload);
    if (identity?.gene_id === geneId && identity.semantic_key === semanticKey2) {
      throw new Error(
        `ERASURE_AUTHORIZATION_DECISION_BINDING_TARGET_MISSING:${event.event_id}`
      );
    }
  }
}
async function legacyDecisionIdentity(events, decisionEvent, loadPayload) {
  let proposalId = decisionEvent.decision_binding?.proposal_id;
  let proposalHash = decisionEvent.decision_binding?.proposal_hash;
  if (!proposalId || !proposalHash) {
    let decisionPayload2;
    try {
      decisionPayload2 = await loadPayload(decisionEvent.payload_hash);
    } catch (error2) {
      if (isMissingPayload(error2, decisionEvent.payload_hash)) return null;
      throw error2;
    }
    const payload = requiredRecord(decisionPayload2, "legacy decision payload");
    proposalId = requiredString(payload.proposal_id, "legacy decision proposal_id");
    proposalHash = requiredHash(payload.proposal_hash, "legacy decision proposal_hash");
  }
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.event_type !== "mutation_proposed" || event.project_id !== decisionEvent.project_id || event.sequence >= decisionEvent.sequence) {
      continue;
    }
    let proposalPayload;
    try {
      proposalPayload = await loadPayload(event.payload_hash);
    } catch (error2) {
      if (isMissingPayload(error2, event.payload_hash)) continue;
      throw error2;
    }
    const proposal = proposalFromPayload(proposalPayload);
    if (proposal.proposal_id !== proposalId || proposal.proposal_hash !== proposalHash) {
      continue;
    }
    return proposalIdentity(proposal);
  }
  return null;
}
async function findEraseProposal(events, projectId, proposalId, proposalHash, geneId, semanticKey2, loadPayload) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.event_type !== "mutation_proposed" || event.project_id !== projectId) continue;
    const proposal = proposalFromPayload(await loadPayload(event.payload_hash));
    if (proposal.proposal_id !== proposalId) continue;
    if (proposal.proposal_hash !== proposalHash) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_HASH_MISMATCH:${proposalId}`);
    }
    const identity = proposalIdentity(proposal);
    if (proposal.action !== "erase" || identity.gene_id !== geneId || identity.semantic_key !== semanticKey2) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_TARGET_MISMATCH:${proposalId}`);
    }
    return event;
  }
  throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_NOT_FOUND:${proposalId}`);
}
function isMissingPayload(error2, hash2) {
  return error2 instanceof Error && error2.message === `PAYLOAD_NOT_FOUND:${hash2}`;
}
async function assertTerminalProposal(event, terminal, geneId, semanticKey2, loadPayload, allowMissing) {
  let payload;
  try {
    payload = await loadPayload(event.payload_hash);
  } catch (error2) {
    if (allowMissing && error2 instanceof Error && error2.message === `PAYLOAD_NOT_FOUND:${event.payload_hash}`) {
      return null;
    }
    throw error2;
  }
  const proposal = proposalFromPayload(payload);
  const identity = proposalIdentity(proposal);
  if (proposal.proposal_id !== terminal.proposal_id || proposal.proposal_hash !== terminal.proposal_hash || proposal.action !== terminal.action || identity.gene_id !== geneId || identity.semantic_key !== semanticKey2) {
    throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_MISMATCH:${terminal.proposal_id}`);
  }
  return proposal;
}
async function assertTerminalDecisionPayload(event, terminal, proposal, geneId, semanticKey2, loadPayload, allowMissing) {
  let value;
  try {
    value = await loadPayload(event.payload_hash);
  } catch (error2) {
    if (allowMissing && isMissingPayload(error2, event.payload_hash)) return;
    throw error2;
  }
  try {
    const payload = requiredRecord(value, "decision payload");
    if (requiredString(payload.proposal_id, "decision proposal_id") !== terminal.proposal_id || requiredHash(payload.proposal_hash, "decision proposal_hash") !== terminal.proposal_hash) {
      throw new Error("decision identity mismatch");
    }
    if (terminal.outcome === "accepted" || terminal.outcome === "superseded") {
      const gene = requiredRecord(payload.gene, "decision gene");
      if (requiredString(gene.gene_id, "decision gene_id") !== geneId || requiredString(gene.semantic_key, "decision semantic_key") !== semanticKey2) {
        throw new Error("decision gene identity mismatch");
      }
      if (proposal !== null) {
        const lineage = requiredRecord(gene.lineage, "decision gene lineage");
        const decisionCandidate = {
          gene_id: gene.gene_id,
          semantic_key: gene.semantic_key,
          kind: gene.kind,
          statement: gene.statement,
          scope: gene.scope,
          expression_predicates: gene.expression_predicates,
          regulates: gene.regulates,
          relationships: lineage.relationships,
          evidence_refs: gene.evidence_refs,
          git_anchor: gene.git_anchor
        };
        if (proposal.candidate_gene === null || canonicalJson(proposal.candidate_gene) !== canonicalJson(decisionCandidate)) {
          throw new Error("decision candidate mismatch");
        }
      }
    }
    if (terminal.outcome === "superseded" || terminal.outcome === "revoked") {
      const targetGeneId = requiredString(payload.target_gene_id, "decision target_gene_id");
      if (proposal !== null && targetGeneId !== proposal.target_gene_id) {
        throw new Error("decision target mismatch");
      }
    }
  } catch (error2) {
    throw new Error(
      `ERASURE_AUTHORIZATION_DECISION_PAYLOAD_MISMATCH:${event.event_id}`,
      { cause: error2 }
    );
  }
}
function proposalFromPayload(value) {
  const wrapper = requiredRecord(value, "proposal payload");
  const proposal = requiredRecord(wrapper.proposal ?? wrapper, "proposal");
  requiredHash(proposal.proposal_hash, "proposal hash");
  return proposal;
}
function proposalIdentity(proposal) {
  const semanticKey2 = requiredString(proposal.semantic_key, "proposal semantic_key");
  if (proposal.action === "introduce" || proposal.action === "supersede") {
    const candidate2 = requiredRecord(proposal.candidate_gene, "proposal candidate_gene");
    return {
      gene_id: requiredString(candidate2.gene_id, "candidate gene_id"),
      semantic_key: requiredString(candidate2.semantic_key, "candidate semantic_key")
    };
  }
  return {
    gene_id: requiredString(proposal.target_gene_id, "proposal target_gene_id"),
    semantic_key: semanticKey2
  };
}
function parseDecisionTerminals(value) {
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error("ERASURE_AUTHORIZATION_TERMINALS_INVALID");
  }
  const proposalIds = /* @__PURE__ */ new Set();
  const decisionIds = /* @__PURE__ */ new Set();
  return value.map((item) => {
    const terminal = requiredRecord(item, "decision terminal");
    const action = requiredAction(terminal.action);
    const outcome = requiredOutcome(terminal.outcome);
    const parsed = {
      proposal_id: requiredString(terminal.proposal_id, "terminal proposal_id"),
      proposal_hash: requiredHash(terminal.proposal_hash, "terminal proposal_hash"),
      action,
      outcome,
      decision_event_id: requiredString(
        terminal.decision_event_id,
        "terminal decision_event_id"
      ),
      decision_payload_hash: requiredHash(
        terminal.decision_payload_hash,
        "terminal decision_payload_hash"
      ),
      proposal_event_id: requiredString(
        terminal.proposal_event_id,
        "terminal proposal_event_id"
      ),
      proposal_payload_hash: requiredHash(
        terminal.proposal_payload_hash,
        "terminal proposal_payload_hash"
      ),
      gene_id: requiredString(terminal.gene_id, "terminal gene_id")
    };
    if (proposalIds.has(parsed.proposal_id) || decisionIds.has(parsed.decision_event_id)) {
      throw new Error("ERASURE_AUTHORIZATION_TERMINAL_DUPLICATE");
    }
    proposalIds.add(parsed.proposal_id);
    decisionIds.add(parsed.decision_event_id);
    return parsed;
  });
}
function requiredDecisionBinding(event) {
  const binding = event.decision_binding;
  if (!binding || binding.decision_event_id !== event.event_id || binding.gene_id === void 0 || binding.semantic_key === void 0) {
    throw new Error(`ERASURE_AUTHORIZATION_DECISION_BINDING_INVALID:${event.event_id}`);
  }
  return binding;
}
function assertOutcomeAction(action, outcome, proposalId) {
  const required2 = outcome === "accepted" ? "introduce" : outcome === "superseded" ? "supersede" : outcome === "revoked" ? "revoke" : null;
  if (required2 !== null && action !== required2) {
    throw new Error(`ERASURE_AUTHORIZATION_ACTION_MISMATCH:${proposalId}`);
  }
}
function hashArray(value, label) {
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  const hashes = value.map((item) => requiredHash(item, label));
  if (new Set(hashes).size !== hashes.length) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_DUPLICATE`);
  }
  return [...hashes].sort();
}
function requiredAction(value) {
  if (!["introduce", "supersede", "revoke", "erase"].includes(String(value))) {
    throw new Error("ERASURE_AUTHORIZATION_ACTION_INVALID");
  }
  return value;
}
function requiredOutcome(value) {
  if (!["accepted", "rejected", "superseded", "revoked"].includes(String(value))) {
    throw new Error("ERASURE_AUTHORIZATION_OUTCOME_INVALID");
  }
  return value;
}
function requiredHash(value, label) {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value;
}
function requiredString(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value;
}
function requiredRecord(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value;
}

// src/kernel/projectLock.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import {
  mkdir as mkdir2,
  lstat as lstat2,
  open,
  readFile as readFile2,
  readdir as readdir2,
  rename as rename2,
  rm as rm2,
  rmdir as rmdir2,
  stat as stat2
} from "node:fs/promises";
import { isAbsolute, relative, resolve as resolve2, sep } from "node:path";
import { setTimeout as delay2 } from "node:timers/promises";
var PROJECT_LOCK_FILENAME = "project.lock";
var RECOVERY_GATE_FILENAME = `${PROJECT_LOCK_FILENAME}.recovery`;
var RECOVERY_GATE_OWNER_PREFIX = ".owner.";
var PROJECT_LOCK_WAIT_MS = 2e3;
var PROJECT_LOCK_RETRY_MS = 10;
var RECOVERY_GATE_STALE_MS = 2e3;
var RECOVERY_STAGING_SCAN_LIMIT = 128;
var RECOVERY_STAGING_PATTERN = /^project\.lock\.recovery\.staging\.([1-9][0-9]*)\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
var RECOVERY_OWNER_PATTERN = /^\.owner\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
var WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = /* @__PURE__ */ new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
var ProjectLock = class {
  project_storage_root;
  lock_path;
  file_operations;
  constructor(projectStorageRoot2, options = {}) {
    this.project_storage_root = resolve2(projectStorageRoot2);
    this.lock_path = resolveContainedPath(this.project_storage_root, PROJECT_LOCK_FILENAME);
    this.file_operations = {
      open: options.file_operations?.open ?? (async (path, flags) => open(path, flags)),
      rm: options.file_operations?.rm ?? (async (path, rmOptions) => rm2(path, rmOptions))
    };
  }
  async withLock(fn) {
    const held = await this.acquire();
    let operationError;
    let operationFailed = false;
    try {
      return await fn();
    } catch (error2) {
      operationError = error2;
      operationFailed = true;
      throw error2;
    } finally {
      try {
        await this.release(held);
      } catch (cleanupError) {
        if (operationFailed) {
          throw new Error(
            `${messageFrom2(operationError)}; project lock cleanup failed: ${messageFrom2(cleanupError)}`,
            { cause: operationError }
          );
        }
        throw cleanupError;
      }
    }
  }
  async acquire() {
    await mkdir2(this.project_storage_root, { recursive: true });
    const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;
    while (true) {
      const held = await this.tryCreate();
      if (held) return held;
      const reclaimed = await this.tryReclaimExpired(deadline);
      if (reclaimed) return reclaimed;
      if (!await delayBeforeDeadline2(deadline)) {
        throw new Error(`Timed out waiting for project lock ${this.lock_path}.`);
      }
    }
  }
  async tryCreate() {
    const acquiredAt = /* @__PURE__ */ new Date();
    const nonce = randomUUID2();
    const owner = {
      pid: process.pid,
      nonce,
      acquired_at: acquiredAt.toISOString(),
      expires_at: new Date(acquiredAt.getTime() + LOCK_LEASE_MS).toISOString()
    };
    let handle;
    try {
      handle = await this.file_operations.open(this.lock_path, "wx");
    } catch (error2) {
      if (isContentionError(error2)) return null;
      throw new Error(`Failed to acquire project lock ${this.lock_path}: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
    let publicationError;
    try {
      await handle.writeFile(JSON.stringify(owner), "utf8");
      await handle.sync();
      await handle.close();
      return { path: this.lock_path, nonce };
    } catch (error2) {
      publicationError = error2;
    }
    const cleanupErrors = [];
    try {
      await handle.close();
    } catch (error2) {
      cleanupErrors.push(error2);
    }
    try {
      await this.file_operations.rm(this.lock_path, { force: true });
    } catch (error2) {
      cleanupErrors.push(error2);
    }
    throw errorWithCleanup(
      `Failed to publish project lock ${this.lock_path}`,
      publicationError,
      "project lock cleanup failed",
      cleanupErrors
    );
  }
  async tryReclaimExpired(deadline) {
    const gate = await acquireRecoveryGate(this.project_storage_root, deadline);
    if (!gate) return null;
    let recoveryError;
    try {
      while (Date.now() <= deadline) {
        const observed = await inspectLock(this.lock_path);
        if (observed.state === "missing") return this.tryCreate();
        if (observed.state === "active") return null;
        if (observed.state === "retry") {
          if (!await delayBeforeDeadline2(deadline)) return null;
          continue;
        }
        const current = await inspectLock(this.lock_path);
        if (current.state === "missing") return this.tryCreate();
        if (current.state === "active") return null;
        if (current.state === "retry") {
          if (!await delayBeforeDeadline2(deadline)) return null;
          continue;
        }
        if (!sameStaleLock2(observed, current)) continue;
        try {
          await this.file_operations.rm(this.lock_path);
        } catch (error2) {
          if (isNodeError2(error2, "ENOENT")) return this.tryCreate();
          if (isTransientWindowsContention2(error2)) {
            if (!await delayBeforeDeadline2(deadline)) return null;
            continue;
          }
          throw new Error(
            `Failed to reclaim expired project lock ${this.lock_path}: ${messageFrom2(error2)}`,
            { cause: error2 }
          );
        }
        return this.tryCreate();
      }
      return null;
    } catch (error2) {
      recoveryError = error2;
      throw error2;
    } finally {
      try {
        await releaseRecoveryGate(gate);
      } catch (cleanupError) {
        if (recoveryError) {
          throw new Error(
            `${messageFrom2(recoveryError)}; project lock recovery gate cleanup failed: ${messageFrom2(cleanupError)}`,
            { cause: recoveryError }
          );
        }
        throw cleanupError;
      }
    }
  }
  async release(held) {
    const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;
    while (true) {
      let raw;
      try {
        raw = await readFile2(held.path, "utf8");
      } catch (error2) {
        if (isNodeError2(error2, "ENOENT")) return;
        if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
        throw new Error(`Failed to inspect owned project lock ${held.path}: ${messageFrom2(error2)}`, {
          cause: error2
        });
      }
      const owner = parseOwner(raw);
      if (!owner || owner.nonce !== held.nonce) return;
      try {
        await this.file_operations.rm(held.path);
        return;
      } catch (error2) {
        if (isNodeError2(error2, "ENOENT")) return;
        if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
        throw new Error(`Failed to release project lock ${held.path}: ${messageFrom2(error2)}`, {
          cause: error2
        });
      }
    }
  }
};
async function inspectLock(path) {
  let before;
  try {
    before = snapshot(await stat2(path));
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention2(error2)) return { state: "retry" };
    throw new Error(`Failed to inspect project lock ${path}: ${messageFrom2(error2)}`, { cause: error2 });
  }
  let raw;
  try {
    raw = await readFile2(path, "utf8");
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention2(error2)) return { state: "retry" };
    throw new Error(`Failed to read project lock ${path}: ${messageFrom2(error2)}`, { cause: error2 });
  }
  let after;
  try {
    after = snapshot(await stat2(path));
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention2(error2)) return { state: "retry" };
    throw new Error(`Failed to inspect project lock ${path}: ${messageFrom2(error2)}`, { cause: error2 });
  }
  if (!sameSnapshot(before, after)) return { state: "retry" };
  const owner = parseOwner(raw);
  if (owner) {
    if (Date.parse(owner.expires_at) > Date.now() || processIsAlive(owner.pid)) {
      return { state: "active" };
    }
    return { state: "stale", raw, snapshot: after };
  }
  if (Date.now() - after.mtimeMs <= LOCK_LEASE_MS) return { state: "active" };
  return { state: "stale", raw, snapshot: after };
}
async function reclaimStaleRecoveryGateStaging(root, deadline) {
  let entries;
  try {
    entries = await readdir2(root, { withFileTypes: true });
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    if (isTransientWindowsContention2(error2)) return false;
    throw new Error(`Failed to scan project lock recovery staging: ${safeErrorCode(error2)}`, {
      cause: error2
    });
  }
  const candidates = entries.filter((entry) => RECOVERY_STAGING_PATTERN.test(entry.name)).sort((left, right) => left.name.localeCompare(right.name));
  for (let offset = 0; offset < candidates.length; offset += RECOVERY_STAGING_SCAN_LIMIT) {
    const batch = candidates.slice(offset, offset + RECOVERY_STAGING_SCAN_LIMIT);
    for (const entry of batch) {
      if (Date.now() > deadline) return false;
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const match = RECOVERY_STAGING_PATTERN.exec(entry.name);
      const pid = match ? Number(match[1]) : Number.NaN;
      if (!Number.isSafeInteger(pid) || pid <= 0 || processIsAlive(pid)) continue;
      if (!await reclaimOneRecoveryStaging(
        root,
        resolveContainedPath(root, entry.name),
        pid,
        deadline
      )) return false;
    }
  }
  return true;
}
async function reclaimOneRecoveryStaging(root, staging, pid, deadline) {
  try {
    return await reclaimOneRecoveryStagingAttempt(root, staging, pid, deadline);
  } catch (error2) {
    if (isTransientWindowsContention2(error2)) return false;
    throw new Error(`Failed to reclaim project lock recovery staging: ${safeErrorCode(error2)}`, {
      cause: error2
    });
  }
}
async function reclaimOneRecoveryStagingAttempt(root, staging, pid, deadline) {
  const observed = await lstatSnapshotOrNull(staging);
  if (!observed || !observed.is_directory || observed.is_symbolic_link) return true;
  if (Date.now() - observed.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS) return true;
  let entries;
  try {
    entries = (await readdir2(staging)).sort();
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    throw error2;
  }
  if (entries.length === 0) {
    const current2 = await lstatSnapshotOrNull(staging);
    if (!current2 || !current2.is_directory || current2.is_symbolic_link || !sameSnapshot(observed.snapshot, current2.snapshot) || Date.now() - current2.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS || processIsAlive(pid)) return true;
    let currentEntries2;
    try {
      currentEntries2 = await readdir2(staging);
    } catch (error2) {
      if (isNodeError2(error2, "ENOENT")) return true;
      throw error2;
    }
    if (currentEntries2.length !== 0) return true;
    return claimAndRemoveRecoveryStaging(root, staging, observed, null, deadline);
  }
  if (entries.length !== 1) return true;
  const ownerMatch = RECOVERY_OWNER_PATTERN.exec(entries[0]);
  if (!ownerMatch) return true;
  const ownerPath = resolveContainedPath(staging, entries[0]);
  const ownerBefore = await lstatSnapshotOrNull(ownerPath);
  if (!ownerBefore || !ownerBefore.is_file || ownerBefore.is_symbolic_link) return true;
  let raw;
  try {
    raw = await readFile2(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    throw error2;
  }
  const ownerAfter = await lstatSnapshotOrNull(ownerPath);
  if (!ownerAfter || !sameSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return true;
  const owner = parseRecoveryStagingOwner(raw);
  if (!owner || owner.token !== ownerMatch[1] || owner.pid !== pid || processIsAlive(owner.pid)) return true;
  const current = await lstatSnapshotOrNull(staging);
  const currentOwner = await lstatSnapshotOrNull(ownerPath);
  let currentEntries;
  let currentRaw;
  try {
    currentEntries = (await readdir2(staging)).sort();
    currentRaw = await readFile2(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    throw error2;
  }
  if (!current || !currentOwner || !current.is_directory || current.is_symbolic_link || !currentOwner.is_file || currentOwner.is_symbolic_link || !sameSnapshot(observed.snapshot, current.snapshot) || !sameSnapshot(ownerAfter.snapshot, currentOwner.snapshot) || currentEntries.length !== 1 || currentEntries[0] !== entries[0] || currentRaw !== raw || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS || processIsAlive(pid)) return true;
  return claimAndRemoveRecoveryStaging(root, staging, observed, {
    basename: entries[0],
    metadata: ownerAfter,
    raw
  }, deadline);
}
async function claimAndRemoveRecoveryStaging(root, staging, observed, owner, deadline) {
  const claimed = resolveContainedPath(
    root,
    `${RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID2()}`
  );
  while (true) {
    try {
      await rename2(staging, claimed);
      break;
    } catch (error2) {
      if (isNodeError2(error2, "ENOENT")) return true;
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      if (isTransientWindowsContention2(error2)) return false;
      throw error2;
    }
  }
  await syncProjectLockDirectory(root);
  const claimedMetadata = await lstatSnapshotOrNull(claimed);
  if (!claimedMetadata || !claimedMetadata.is_directory || claimedMetadata.is_symbolic_link || !sameFileIdentity(observed.snapshot, claimedMetadata.snapshot)) return false;
  const claimedEntries = (await readdir2(claimed)).sort();
  if (owner === null) {
    if (claimedEntries.length !== 0) return false;
  } else {
    if (claimedEntries.length !== 1 || claimedEntries[0] !== owner.basename) return false;
    const claimedOwnerPath = resolveContainedPath(claimed, owner.basename);
    const claimedOwner = await lstatSnapshotOrNull(claimedOwnerPath);
    if (!claimedOwner || !claimedOwner.is_file || claimedOwner.is_symbolic_link || !sameFileIdentity(owner.metadata.snapshot, claimedOwner.snapshot) || await readFile2(claimedOwnerPath, "utf8") !== owner.raw) return false;
    if (!await removeFileWithRetry(claimedOwnerPath, deadline)) return false;
  }
  if (!await removeEmptyDirectoryWithRetry(claimed, deadline)) return false;
  await syncProjectLockDirectory(root);
  return true;
}
function parseRecoveryStagingOwner(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const owner = value;
  if (Object.keys(owner).sort().join("\0") !== "acquired_at\0pid\0token") return null;
  if (typeof owner.token !== "string" || !RECOVERY_OWNER_PATTERN.test(`.owner.${owner.token}`)) {
    return null;
  }
  if (!Number.isSafeInteger(owner.pid) || Number(owner.pid) <= 0) return null;
  if (typeof owner.acquired_at !== "string" || !Number.isFinite(Date.parse(owner.acquired_at))) {
    return null;
  }
  return {
    token: owner.token,
    pid: Number(owner.pid),
    acquired_at: owner.acquired_at
  };
}
async function lstatSnapshotOrNull(path) {
  try {
    const metadata = await lstat2(path);
    return {
      snapshot: snapshot(metadata),
      is_directory: metadata.isDirectory(),
      is_file: metadata.isFile(),
      is_symbolic_link: metadata.isSymbolicLink()
    };
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return null;
    throw error2;
  }
}
async function removeFileWithRetry(path, deadline) {
  while (true) {
    try {
      await rm2(path);
      return true;
    } catch (error2) {
      if (isNodeError2(error2, "ENOENT")) return true;
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      if (isTransientWindowsContention2(error2)) return false;
      throw error2;
    }
  }
}
async function removeEmptyDirectoryWithRetry(path, deadline) {
  while (true) {
    try {
      await rmdir2(path);
      return true;
    } catch (error2) {
      if (isNodeError2(error2, "ENOENT")) return true;
      if (isNodeError2(error2, "ENOTEMPTY")) return false;
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      if (isTransientWindowsContention2(error2)) return false;
      throw error2;
    }
  }
}
async function syncProjectLockDirectory(path) {
  let handle;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (error2) {
    if (!isUnsupportedWindowsDirectorySyncError(error2)) throw error2;
  } finally {
    await handle?.close();
  }
}
async function acquireRecoveryGate(root, deadline) {
  const target = resolveContainedPath(root, RECOVERY_GATE_FILENAME);
  const token = randomUUID2();
  const ownerName = `${RECOVERY_GATE_OWNER_PREFIX}${token}`;
  const content = JSON.stringify({
    token,
    pid: process.pid,
    acquired_at: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (!await reclaimStaleRecoveryGateStaging(root, deadline)) return null;
  while (Date.now() <= deadline) {
    let targetMetadata;
    try {
      targetMetadata = await lstatSnapshotOrNull(target);
    } catch (error2) {
      if (isTransientWindowsContention2(error2)) return null;
      else throw new Error(`Failed to inspect project lock recovery gate ${target}: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
    if (targetMetadata) {
      if (!targetMetadata.is_directory || targetMetadata.is_symbolic_link) {
        throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
      }
      if (await recoverStaleRecoveryGate(root, target, deadline)) continue;
      return null;
    }
    const staging = resolveContainedPath(
      root,
      `${RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID2()}`
    );
    const stagingOwner = resolveContainedPath(staging, ownerName);
    try {
      await mkdir2(staging);
      await writeGateOwner(stagingOwner, content);
    } catch (error2) {
      await cleanupGateStaging(staging, stagingOwner, deadline, error2);
      if (isContentionError(error2)) return null;
      throw new Error(`Failed to stage project lock recovery gate ${target}: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
    try {
      await rename2(staging, target);
      return {
        path: target,
        owner_path: resolveContainedPath(target, ownerName),
        token
      };
    } catch (error2) {
      await cleanupGateStaging(staging, stagingOwner, deadline, error2);
      if (isGateContentionError(error2)) {
        if (await recoverStaleRecoveryGate(root, target, deadline)) continue;
        return null;
      }
      throw new Error(`Failed to publish project lock recovery gate ${target}: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
  }
  return null;
}
async function writeGateOwner(path, content) {
  const handle = await open(path, "wx");
  let primaryError;
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } catch (error2) {
    primaryError = error2;
  }
  try {
    await handle.close();
  } catch (cleanupError) {
    if (primaryError) {
      throw new Error(
        `${messageFrom2(primaryError)}; recovery gate owner close failed: ${messageFrom2(cleanupError)}`,
        { cause: primaryError }
      );
    }
    throw cleanupError;
  }
  if (primaryError) throw primaryError;
}
async function recoverStaleRecoveryGate(root, target, deadline) {
  let observed;
  try {
    observed = await lstatSnapshotOrNull(target);
  } catch (error2) {
    if (isTransientWindowsContention2(error2)) return false;
    throw error2;
  }
  if (!observed) return true;
  if (!observed.is_directory || observed.is_symbolic_link) {
    throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
  }
  if (Date.now() - observed.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS) return false;
  let entries;
  try {
    entries = await readdir2(target);
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    if (isTransientWindowsContention2(error2)) return false;
    throw error2;
  }
  if (entries.length === 0) {
    const current2 = await lstatSnapshotOrNull(target);
    if (!current2) return true;
    if (!current2.is_directory || current2.is_symbolic_link) {
      throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
    }
    if (!sameSnapshot(observed.snapshot, current2.snapshot) || Date.now() - current2.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS) return false;
    return claimAndRemoveRecoveryStaging(root, target, observed, null, deadline);
  }
  if (entries.length !== 1 || !entries[0].startsWith(RECOVERY_GATE_OWNER_PREFIX)) {
    throw new Error(`Invalid project lock recovery gate ${target}: unexpected artifacts.`);
  }
  const ownerPath = resolveContainedPath(target, entries[0]);
  const ownerBefore = await lstatSnapshotOrNull(ownerPath);
  if (!ownerBefore) return true;
  if (!ownerBefore.is_file || ownerBefore.is_symbolic_link) {
    throw new Error(`Unsafe project lock recovery gate owner ${ownerPath}: symbolic links and non-files are forbidden.`);
  }
  let raw;
  try {
    raw = await readFile2(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    if (isTransientWindowsContention2(error2)) return false;
    throw error2;
  }
  const ownerAfter = await lstatSnapshotOrNull(ownerPath);
  if (!ownerAfter || !sameSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return false;
  if (gateOwnerIsAlive(raw)) return false;
  let currentEntries;
  let currentRaw;
  let current;
  let currentOwner;
  try {
    current = await lstatSnapshotOrNull(target);
    currentOwner = await lstatSnapshotOrNull(ownerPath);
    currentEntries = await readdir2(target);
    currentRaw = await readFile2(ownerPath, "utf8");
  } catch (error2) {
    if (isNodeError2(error2, "ENOENT")) return true;
    if (isTransientWindowsContention2(error2)) return false;
    throw error2;
  }
  if (!current || !currentOwner || !current.is_directory || current.is_symbolic_link || !currentOwner.is_file || currentOwner.is_symbolic_link || !sameSnapshot(observed.snapshot, current.snapshot) || !sameSnapshot(ownerAfter.snapshot, currentOwner.snapshot) || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS || currentEntries.length !== 1 || currentEntries[0] !== entries[0] || currentRaw !== raw || gateOwnerIsAlive(currentRaw)) return false;
  return claimAndRemoveRecoveryStaging(root, target, observed, {
    basename: entries[0],
    metadata: ownerAfter,
    raw
  }, deadline);
}
async function releaseRecoveryGate(gate) {
  const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;
  while (true) {
    let raw;
    try {
      raw = await readFile2(gate.owner_path, "utf8");
    } catch (error2) {
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      throw new Error(`Failed to read project lock recovery gate ${gate.path}: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
    if (gateToken(raw) !== gate.token) {
      throw new Error(`Project lock recovery gate ownership changed at ${gate.path}.`);
    }
    try {
      await rm2(gate.owner_path);
      break;
    } catch (error2) {
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      throw new Error(`Failed to remove project lock recovery gate owner: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
  }
  while (true) {
    try {
      await rmdir2(gate.path);
      return;
    } catch (error2) {
      if (isNodeError2(error2, "ENOENT")) return;
      if (isTransientWindowsContention2(error2) && await delayBeforeDeadline2(deadline)) continue;
      throw new Error(`Failed to remove project lock recovery gate: ${messageFrom2(error2)}`, {
        cause: error2
      });
    }
  }
}
async function cleanupGateStaging(staging, ownerPath, deadline, primaryError) {
  try {
    while (true) {
      try {
        await rm2(ownerPath, { force: true });
        break;
      } catch (error2) {
        if (!isTransientWindowsContention2(error2) || !await delayBeforeDeadline2(deadline)) throw error2;
      }
    }
    while (true) {
      try {
        await rmdir2(staging);
        return;
      } catch (error2) {
        if (isNodeError2(error2, "ENOENT")) return;
        if (!isTransientWindowsContention2(error2) || !await delayBeforeDeadline2(deadline)) throw error2;
      }
    }
  } catch (cleanupError) {
    throw new Error(
      `${messageFrom2(primaryError)}; project lock recovery staging cleanup failed: ${messageFrom2(cleanupError)}`,
      { cause: primaryError }
    );
  }
}
function parseOwner(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const owner = value;
  if (!Number.isSafeInteger(owner.pid) || Number(owner.pid) <= 0) return null;
  if (typeof owner.nonce !== "string" || owner.nonce.length === 0) return null;
  if (typeof owner.acquired_at !== "string" || !Number.isFinite(Date.parse(owner.acquired_at))) {
    return null;
  }
  if (typeof owner.expires_at !== "string" || !Number.isFinite(Date.parse(owner.expires_at))) {
    return null;
  }
  return {
    pid: Number(owner.pid),
    nonce: owner.nonce,
    acquired_at: owner.acquired_at,
    expires_at: owner.expires_at
  };
}
function gateOwnerIsAlive(raw) {
  let pid;
  try {
    pid = JSON.parse(raw).pid;
  } catch {
    return false;
  }
  return Number.isSafeInteger(pid) && Number(pid) > 0 && processIsAlive(Number(pid));
}
function gateToken(raw) {
  try {
    return JSON.parse(raw).token;
  } catch {
    return void 0;
  }
}
function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error2) {
    return !isNodeError2(error2, "ESRCH");
  }
}
function snapshot(value) {
  return {
    birthtimeMs: value.birthtimeMs,
    ctimeMs: value.ctimeMs,
    dev: value.dev,
    ino: value.ino,
    mtimeMs: value.mtimeMs,
    size: value.size
  };
}
function sameStaleLock2(left, right) {
  return left.raw === right.raw && sameSnapshot(left.snapshot, right.snapshot);
}
function sameSnapshot(left, right) {
  return left.birthtimeMs === right.birthtimeMs && left.ctimeMs === right.ctimeMs && left.dev === right.dev && left.ino === right.ino && left.mtimeMs === right.mtimeMs && left.size === right.size;
}
function sameFileIdentity(left, right) {
  return left.birthtimeMs === right.birthtimeMs && left.dev === right.dev && left.ino === right.ino;
}
async function delayBeforeDeadline2(deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return false;
  await delay2(Math.min(PROJECT_LOCK_RETRY_MS, remaining));
  return true;
}
function resolveContainedPath(root, name) {
  const target = resolve2(root, name);
  const relativePath = relative(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error(`Project lock path escapes storage root ${root}.`);
  }
  return target;
}
function isContentionError(error2) {
  return isNodeError2(error2, "EEXIST") || isTransientWindowsContention2(error2);
}
function isGateContentionError(error2) {
  return isContentionError(error2) || isNodeError2(error2, "ENOTEMPTY");
}
function isTransientWindowsContention2(error2) {
  return process.platform === "win32" && ["EACCES", "EBUSY", "EPERM"].includes(
    error2?.code ?? ""
  );
}
function isUnsupportedWindowsDirectorySyncError(error2) {
  return process.platform === "win32" && error2 instanceof Error && "code" in error2 && typeof error2.code === "string" && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES.has(error2.code);
}
function isNodeError2(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function messageFrom2(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}
function safeErrorCode(error2) {
  return error2 instanceof Error && "code" in error2 && typeof error2.code === "string" ? error2.code.slice(0, 32) : "UNKNOWN";
}
function errorWithCleanup(prefix, primaryError, cleanupLabel, cleanupErrors) {
  const cleanupSuffix = cleanupErrors.length === 0 ? "" : `; ${cleanupLabel}: ${cleanupErrors.map(messageFrom2).join("; ")}`;
  return new Error(`${prefix}: ${messageFrom2(primaryError)}${cleanupSuffix}`, {
    cause: primaryError
  });
}

// src/kernel/indexes.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import {
  lstat as lstat3,
  mkdir as mkdir3,
  open as open2,
  readFile as readFile3,
  realpath,
  rename as rename3,
  rm as rm3
} from "node:fs/promises";
import { isAbsolute as isAbsolute2, relative as relative2, resolve as resolve3, sep as sep2 } from "node:path";
import { setTimeout as delay3 } from "node:timers/promises";
var EXPRESSION_INDEX_FILENAME = "expression-v1.json";
var PHENOTYPE_INDEX_FILENAME = "phenotype-v1.json";
var HASH_PATTERN2 = /^[0-9a-f]{64}$/;
var WINDOWS_RETRY_LIMIT = 8;
var WINDOWS_RETRY_MS = 10;
var WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES2 = /* @__PURE__ */ new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
function buildExpressionIndex(state, head) {
  const projectId = requireProjectId(state);
  const genes = [...state.genotype.genes.values()].filter((gene) => gene.status !== "erased").map((gene) => {
    const payloadHash = gene.lineage.payload_hashes.at(-1);
    if (!payloadHash || !HASH_PATTERN2.test(payloadHash)) {
      throw new Error(`INDEX_GENE_PAYLOAD_HASH_INVALID:${gene.gene_id}`);
    }
    return {
      gene_id: gene.gene_id,
      semantic_key: gene.semantic_key,
      kind: gene.kind,
      status: gene.status,
      scope: cloneScope(gene.scope),
      expression_predicates: {
        task_kinds: [...gene.expression_predicates.task_kinds],
        operations: [...gene.expression_predicates.operations]
      },
      regulates: [...gene.regulates],
      relationships: gene.lineage.relationships.map((relationship) => ({ ...relationship })),
      git_anchor: gene.git_anchor,
      payload_hash: payloadHash,
      constraint_hash: sha256Canonical({
        kind: gene.kind,
        statement: gene.statement,
        scope: gene.scope,
        expression_predicates: gene.expression_predicates,
        regulates: gene.regulates
      })
    };
  }).sort(compareGeneRecords);
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: projectId,
    source_head_hash: headHash(head),
    genes
  };
}
function buildPhenotypeIndex(state, head) {
  const observations = [...state.phenotype.observations.values()].map((observation) => ({
    observation_id: observation.observation_id,
    fact_type: observation.fact_type,
    paths: [...observation.paths],
    git_anchor: observation.git_anchor
  })).sort((left, right) => compareText(left.observation_id, right.observation_id));
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: requireProjectId(state),
    source_head_hash: headHash(head),
    observations
  };
}
async function readExpressionIndex(paths, expectedHead) {
  return readIndex(
    resolve3(paths.project_storage_root),
    EXPRESSION_INDEX_FILENAME,
    expectedHead,
    parseExpressionIndex
  );
}
async function writeIndexesAtomically(paths, state, head, overrides = {}) {
  const operations = indexFileOperations(overrides);
  const root = resolve3(paths.project_storage_root);
  const directory = containedPath(root, "indexes");
  const expression = buildExpressionIndex(state, head);
  const phenotype = buildPhenotypeIndex(state, head);
  const publications = [
    {
      target: containedPath(root, "indexes", EXPRESSION_INDEX_FILENAME),
      bytes: Buffer.from(`${canonicalJson(expression)}
`, "utf8")
    },
    {
      target: containedPath(root, "indexes", PHENOTYPE_INDEX_FILENAME),
      bytes: Buffer.from(`${canonicalJson(phenotype)}
`, "utf8")
    }
  ];
  const temporaries = [];
  try {
    await ensureSafeIndexParent(root, directory, operations);
    for (const publication of publications) {
      await assertSafeIndexParent(root, directory);
      const temporary = containedPath(
        root,
        "indexes",
        `.${publication.target.split(/[\\/]/).at(-1)}.${process.pid}.${randomUUID3()}.tmp`
      );
      temporaries.push(temporary);
      await writeSynced(temporary, publication.bytes, operations);
    }
    for (let index = 0; index < publications.length; index += 1) {
      await assertSafeIndexParent(root, directory);
      await assertReplaceableIndexTarget(publications[index].target);
      await retryWindowsOperation(() => operations.rename(
        temporaries[index],
        publications[index].target
      ));
      temporaries[index] = "";
      await assertSafeIndexParent(root, directory);
      await assertRegularIndexFile(publications[index].target);
    }
    await assertSafeIndexParent(root, directory);
    await operations.sync_directory(directory);
    await assertSafeIndexParent(root, directory);
    await operations.sync_directory(root);
  } catch (error2) {
    const cleanupErrors = [];
    for (const temporary of temporaries) {
      if (!temporary) continue;
      try {
        await assertSafeIndexParent(root, directory);
        await retryWindowsOperation(() => operations.rm(temporary, { force: true }));
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    const suffix = cleanupErrors.length === 0 ? "" : `; index temporary cleanup failed: ${cleanupErrors.map(messageFrom3).join("; ")}`;
    throw new Error(`Failed to publish kernel indexes: ${messageFrom3(error2)}${suffix}`, {
      cause: error2
    });
  }
}
async function readIndex(root, filename, expectedHead, parse3) {
  const directory = containedPath(root, "indexes");
  const parentStatus = await inspectIndexParent(root, directory);
  if (parentStatus !== "ok") {
    return { status: parentStatus, index: null };
  }
  const path = containedPath(root, "indexes", filename);
  try {
    const metadata = await lstat3(path);
    if (!metadata.isFile() || metadata.isSymbolicLink()) {
      return { status: "invalid", index: null };
    }
    const raw = await readFile3(path, "utf8");
    if (await inspectIndexParent(root, directory) !== "ok") {
      return { status: "invalid", index: null };
    }
    const afterRead = await lstat3(path);
    if (!afterRead.isFile() || afterRead.isSymbolicLink()) {
      return { status: "invalid", index: null };
    }
    const parsed = parse3(JSON.parse(raw));
    if (raw !== `${canonicalJson(parsed)}
`) return { status: "invalid", index: null };
    if (parsed.source_head_hash !== expectedHead) return { status: "stale", index: null };
    return { status: "ok", index: parsed };
  } catch (error2) {
    return isNodeError3(error2, "ENOENT") ? { status: "missing", index: null } : { status: "invalid", index: null };
  }
}
async function ensureSafeIndexParent(root, directory, operations) {
  await ensurePlainDirectory(root, "project storage root", operations);
  await assertPlainDirectory(root, "project storage root");
  await ensurePlainDirectory(directory, "kernel indexes directory", operations);
  await assertSafeIndexParent(root, directory);
}
async function ensurePlainDirectory(path, label, operations) {
  try {
    await assertPlainDirectory(path, label);
    return;
  } catch (error2) {
    if (!isNodeError3(error2, "ENOENT")) throw error2;
  }
  await operations.mkdir(path);
  await assertPlainDirectory(path, label);
}
async function assertSafeIndexParent(root, directory) {
  await assertPlainDirectory(root, "project storage root");
  await assertPlainDirectory(directory, "kernel indexes directory");
  const [actualRoot, actualDirectory] = await Promise.all([
    realpath(root),
    realpath(directory)
  ]);
  const relativeDirectory = relative2(actualRoot, actualDirectory);
  const normalizedDirectory = process.platform === "win32" ? relativeDirectory.toLowerCase() : relativeDirectory;
  if (normalizedDirectory !== "indexes") {
    throw new Error("Kernel indexes directory escapes the real project storage root.");
  }
}
async function inspectIndexParent(root, directory) {
  try {
    await assertSafeIndexParent(root, directory);
    return "ok";
  } catch (error2) {
    return isNodeError3(error2, "ENOENT") ? "missing" : "invalid";
  }
}
async function assertPlainDirectory(path, label) {
  const metadata = await lstat3(path);
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) {
    throw new Error(`${label} must be a plain directory.`);
  }
}
async function assertReplaceableIndexTarget(path) {
  try {
    await assertRegularIndexFile(path);
  } catch (error2) {
    if (isNodeError3(error2, "ENOENT")) return;
    throw error2;
  }
}
async function assertRegularIndexFile(path) {
  const metadata = await lstat3(path);
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error("Kernel index target must be a regular file.");
  }
}
function parseExpressionIndex(value) {
  const index = exactRecord(
    value,
    ["genes", "project_id", "schema_version", "source_head_hash"],
    "expression index"
  );
  if (index.schema_version !== KERNEL_SCHEMA_VERSION) throw new Error("Invalid expression index schema.");
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: requiredString2(index.project_id, "expression index project_id"),
    source_head_hash: requiredString2(index.source_head_hash, "expression index source_head_hash"),
    genes: parseArray(index.genes, "expression index genes", parseGeneIndexRecord)
  };
}
function parseGeneIndexRecord(value) {
  const record3 = exactRecord(value, [
    "constraint_hash",
    "expression_predicates",
    "gene_id",
    "git_anchor",
    "kind",
    "payload_hash",
    "regulates",
    "relationships",
    "scope",
    "semantic_key",
    "status"
  ], "gene index record");
  const kind = requiredString2(record3.kind, "gene index kind");
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error("Invalid gene index kind.");
  }
  const status = requiredString2(record3.status, "gene index status");
  if (!["active", "recessive", "superseded", "revoked", "erased"].includes(status)) {
    throw new Error("Invalid gene index status.");
  }
  const scope = exactRecord(record3.scope, ["modules", "paths"], "gene index scope");
  const predicates = exactRecord(
    record3.expression_predicates,
    ["operations", "task_kinds"],
    "gene index predicates"
  );
  return {
    gene_id: requiredString2(record3.gene_id, "gene index gene_id"),
    semantic_key: requiredString2(record3.semantic_key, "gene index semantic_key"),
    kind,
    status,
    scope: {
      paths: stringArray(scope.paths, "gene index paths"),
      modules: stringArray(scope.modules, "gene index modules")
    },
    expression_predicates: {
      task_kinds: stringArray(predicates.task_kinds, "gene index task kinds"),
      operations: stringArray(predicates.operations, "gene index operations")
    },
    regulates: stringArray(record3.regulates, "gene index regulates"),
    relationships: parseArray(record3.relationships, "gene index relationships", (item) => {
      const relationship = exactRecord(item, ["gene_id", "type"], "gene index relationship");
      const type = requiredString2(relationship.type, "gene index relationship type");
      if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
        throw new Error("Invalid gene index relationship type.");
      }
      return {
        gene_id: requiredString2(relationship.gene_id, "gene index relationship gene_id"),
        type
      };
    }),
    git_anchor: nullableString(record3.git_anchor, "gene index git_anchor"),
    payload_hash: requiredHash2(record3.payload_hash, "gene index payload_hash"),
    constraint_hash: requiredHash2(record3.constraint_hash, "gene index constraint_hash")
  };
}
function indexFileOperations(overrides) {
  return {
    open: overrides.open ?? (async (path, flags) => open2(path, flags)),
    rename: overrides.rename ?? (async (source, target) => rename3(source, target)),
    rm: overrides.rm ?? (async (path, options) => rm3(path, options)),
    mkdir: overrides.mkdir ?? (async (path) => {
      await mkdir3(path, { recursive: true });
    }),
    sync_directory: overrides.sync_directory ?? syncDirectory
  };
}
async function writeSynced(path, bytes, operations) {
  let handle;
  let primaryError;
  try {
    handle = await operations.open(path, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
  } catch (error2) {
    primaryError = error2;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (error2) {
      if (!primaryError) primaryError = error2;
    }
  }
  if (primaryError) throw primaryError;
}
async function syncDirectory(path) {
  let handle;
  let primaryError;
  try {
    handle = await open2(path, "r");
    await handle.sync();
  } catch (error2) {
    if (!isUnsupportedWindowsDirectorySyncError2(error2)) primaryError = error2;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (error2) {
      if (!primaryError) primaryError = error2;
    }
  }
  if (primaryError) throw primaryError;
}
async function retryWindowsOperation(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error2) {
      if (!isTransientWindowsContention3(error2) || attempt >= WINDOWS_RETRY_LIMIT - 1) throw error2;
      await delay3(WINDOWS_RETRY_MS);
    }
  }
}
function requireProjectId(state) {
  if (!state.project_id) throw new Error("INDEX_PROJECT_ID_MISSING");
  return state.project_id;
}
function headHash(head) {
  return typeof head === "string" ? head : head.event_hash;
}
function cloneScope(scope) {
  return { paths: [...scope.paths], modules: [...scope.modules] };
}
function compareGeneRecords(left, right) {
  return compareText(left.semantic_key, right.semantic_key) || compareText(left.gene_id, right.gene_id);
}
function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}
function containedPath(root, ...parts) {
  const target = resolve3(root, ...parts);
  const relativePath = relative2(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep2}`) || isAbsolute2(relativePath)) {
    throw new Error("Kernel index path escapes the project storage root.");
  }
  return target;
}
function exactRecord(value, keys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const record3 = value;
  const actual = Object.keys(record3).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unexpected or missing fields`);
  }
  return record3;
}
function parseArray(value, label, parse3) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value.map(parse3);
}
function stringArray(value, label) {
  return parseArray(value, label, (item) => requiredString2(item, label));
}
function requiredString2(value, label) {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a nonempty string`);
  return value;
}
function nullableString(value, label) {
  return value === null ? null : requiredString2(value, label);
}
function requiredHash2(value, label) {
  const hash2 = requiredString2(value, label);
  if (!HASH_PATTERN2.test(hash2)) throw new Error(`${label} must be a SHA-256 hash`);
  return hash2;
}
function isUnsupportedWindowsDirectorySyncError2(error2) {
  return process.platform === "win32" && error2 instanceof Error && "code" in error2 && typeof error2.code === "string" && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES2.has(error2.code);
}
function isTransientWindowsContention3(error2) {
  return process.platform === "win32" && ["EACCES", "EBUSY", "EPERM"].includes(
    error2?.code ?? ""
  );
}
function isNodeError3(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function messageFrom3(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}

// src/kernel/recovery.ts
import { randomUUID as randomUUID5 } from "node:crypto";
import {
  lstat as lstat5,
  mkdir as mkdir5,
  open as open4,
  readFile as readFile5,
  readdir as readdir3,
  rename as rename5,
  rm as rm5
} from "node:fs/promises";
import { basename as basename3, isAbsolute as isAbsolute4, relative as relative4, resolve as resolve5, sep as sep4 } from "node:path";

// src/kernel/recoveryJournal.ts
import { createHash as createHash2, randomUUID as randomUUID4 } from "node:crypto";
import {
  lstat as lstat4,
  mkdir as mkdir4,
  open as open3,
  readFile as readFile4,
  rename as rename4,
  rm as rm4
} from "node:fs/promises";
import { basename as basename2, isAbsolute as isAbsolute3, relative as relative3, resolve as resolve4, sep as sep3 } from "node:path";
import { setTimeout as delay4 } from "node:timers/promises";
var RECOVERY_PENDING_FILENAME = "recovery.pending.json";
var UUID_PATTERN_TEXT = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
var PAYLOAD_PUBLISH_TEMP_PATTERN = new RegExp(
  `^\\.[0-9a-f]{64}\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
var HEAD_PUBLISH_TEMP_PATTERN = new RegExp(
  `^\\.head\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
var LEDGER_RECOVERY_TEMP_PATTERN = new RegExp(
  `^\\.recovery-[1-9][0-9]*-${UUID_PATTERN_TEXT}\\.tmp$`
);
var RECOVERY_PENDING_TEMP_PATTERN = new RegExp(
  `^\\.recovery\\.pending\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
var HASH_PATTERN3 = /^[0-9a-f]{64}$/;
var SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
var PAYLOAD_BASENAME_PATTERN = /^[0-9a-f]{64}\.json$/;
var QUARANTINE_PATTERN = new RegExp(`^q-${UUID_PATTERN_TEXT}\\.bin$`);
var MAX_LEGACY_PENDING_BYTES = 262144;
var MAX_PENDING_WRITE_BYTES = 65536;
var MAX_PENDING_ACTIONS = 1024;
var MAX_PERSISTED_ARRAY_ITEMS = 64;
var WINDOWS_RETRY_LIMIT2 = 8;
var WINDOWS_RETRY_MS2 = 10;
var WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES3 = /* @__PURE__ */ new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
function pendingErasedPayloadHashes(pending) {
  return pending.schema_version === 1 ? [...pending.erased_payload_hashes] : pending.erased_payload_hash_batches.flat();
}
function pendingRecoveryWithErasedPayloadHashes(base, hashes) {
  const validated = hashes.map((hash2) => requiredHash3(hash2, "erased payload hash"));
  assertUnique(validated, "erased payload hashes");
  if (validated.length <= MAX_PERSISTED_ARRAY_ITEMS) {
    return {
      ...base,
      schema_version: 1,
      erased_payload_hashes: [...validated]
    };
  }
  const batches = [];
  for (let index = 0; index < validated.length; index += MAX_PERSISTED_ARRAY_ITEMS) {
    batches.push(validated.slice(index, index + MAX_PERSISTED_ARRAY_ITEMS));
  }
  if (batches.length > MAX_PERSISTED_ARRAY_ITEMS) {
    throw new Error("Pending ledger recovery erasure batches exceed the item limit.");
  }
  return {
    ...base,
    schema_version: 2,
    erased_payload_hash_batches: batches
  };
}
function recoveryPendingPath(root) {
  return containedPath2(resolve4(root), "ledger", RECOVERY_PENDING_FILENAME);
}
function hashRecoveryBytes(bytes) {
  return createHash2("sha256").update(bytes).digest("hex");
}
async function readPendingRecovery(root) {
  const target = recoveryPendingPath(root);
  let metadata;
  try {
    metadata = await lstat4(target);
  } catch (error2) {
    if (isNodeError4(error2, "ENOENT")) return null;
    throw new Error(`Failed to inspect pending ledger recovery: ${safeMessage(error2)}`, {
      cause: error2
    });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error("Invalid pending ledger recovery artifact.");
  }
  if (metadata.size > MAX_LEGACY_PENDING_BYTES) {
    throw new Error("Invalid pending ledger recovery: metadata exceeds the size limit.");
  }
  let raw;
  try {
    raw = await readFile4(target, "utf8");
  } catch (error2) {
    throw new Error(`Failed to read pending ledger recovery: ${safeMessage(error2)}`, {
      cause: error2
    });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error2) {
    throw new Error("Invalid pending ledger recovery: malformed JSON.", { cause: error2 });
  }
  const pending = validatePendingRecovery(parsed);
  if (raw !== `${canonicalJson(pending)}
`) {
    throw new Error("Invalid pending ledger recovery: metadata is not canonical.");
  }
  return pending;
}
async function writePendingRecovery(root, pending) {
  const validated = validatePendingRecovery(pending);
  const ledger = containedPath2(resolve4(root), "ledger");
  const target = containedPath2(ledger, RECOVERY_PENDING_FILENAME);
  const temporaryName = `.${RECOVERY_PENDING_FILENAME}.${process.pid}.${randomUUID4()}.tmp`;
  if (!RECOVERY_PENDING_TEMP_PATTERN.test(temporaryName)) {
    throw new Error("Unsafe pending ledger recovery temporary filename generated.");
  }
  const temporary = containedPath2(ledger, temporaryName);
  const bytes = Buffer.from(`${canonicalJson(validated)}
`, "utf8");
  if (bytes.length > MAX_PENDING_WRITE_BYTES) {
    throw new Error("Pending ledger recovery metadata exceeds the size limit.");
  }
  await mkdir4(ledger, { recursive: true });
  let handle;
  let primaryError;
  try {
    handle = await open3(temporary, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = void 0;
    await retryWindowsOperation2(() => rename4(temporary, target));
    await syncRecoveryDirectory(ledger);
    return;
  } catch (error2) {
    primaryError = error2;
  }
  const cleanupErrors = [];
  if (handle) {
    try {
      await handle.close();
    } catch (error2) {
      cleanupErrors.push(error2);
    }
  }
  try {
    await retryWindowsOperation2(() => rm4(temporary, { force: true }));
  } catch (error2) {
    cleanupErrors.push(error2);
  }
  const cleanup = cleanupErrors.length === 0 ? "" : `; temporary cleanup failed: ${cleanupErrors.map(safeMessage).join("; ")}`;
  throw new Error(`Failed to persist pending ledger recovery: ${safeMessage(primaryError)}${cleanup}`, {
    cause: primaryError
  });
}
async function clearPendingRecovery(root) {
  const target = recoveryPendingPath(root);
  try {
    await retryWindowsOperation2(() => rm4(target));
  } catch (error2) {
    if (isNodeError4(error2, "ENOENT")) return;
    throw new Error(`Failed to clear pending ledger recovery: ${safeMessage(error2)}`, {
      cause: error2
    });
  }
  await syncRecoveryDirectory(containedPath2(resolve4(root), "ledger"));
}
async function syncRecoveryDirectory(path) {
  let handle;
  let primaryError;
  try {
    handle = await open3(path, "r");
    await handle.sync();
  } catch (error2) {
    if (!isUnsupportedWindowsDirectorySyncError3(error2)) primaryError = error2;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (error2) {
      if (!primaryError) primaryError = error2;
    }
  }
  if (primaryError) {
    throw new Error(`Failed to sync recovery directory ${basename2(path)}: ${safeMessage(primaryError)}`, {
      cause: primaryError
    });
  }
}
function validatePendingRecovery(value) {
  if (!isRecord(value)) throw new Error("Invalid pending ledger recovery metadata.");
  const commonKeys = [
    "base_head_hash",
    "base_head_segment",
    "base_head_sequence",
    "ledger_orphan_files",
    "orphan_files",
    "recovery_event_hash",
    "schema_version",
    "tail_repairs"
  ];
  const schemaVersion = value.schema_version;
  const erasureKey = schemaVersion === 1 ? "erased_payload_hashes" : schemaVersion === 2 ? "erased_payload_hash_batches" : null;
  if (erasureKey === null || !sameKeys(value, [...commonKeys, erasureKey])) {
    throw new Error("Invalid pending ledger recovery schema.");
  }
  if (!Number.isSafeInteger(value.base_head_sequence) || Number(value.base_head_sequence) < 0) {
    throw new Error("Invalid pending ledger recovery base head sequence.");
  }
  const baseHeadSequence = Number(value.base_head_sequence);
  const baseHeadHash = nullableHash(value.base_head_hash, "base head hash");
  const recoveryEventHash = nullableHash(value.recovery_event_hash, "recovery event hash");
  const baseHeadSegment = value.base_head_segment;
  if (baseHeadSegment !== null && (typeof baseHeadSegment !== "string" || !isCanonicalSegment(baseHeadSegment))) {
    throw new Error("Invalid pending ledger recovery base head segment.");
  }
  if (baseHeadSequence === 0 && (baseHeadHash !== null || baseHeadSegment !== null) || baseHeadSequence > 0 && (baseHeadHash === null || baseHeadSegment === null)) {
    throw new Error("Invalid pending ledger recovery base head identity.");
  }
  const tailRepairs = validateArray(value.tail_repairs, "tail repairs").map((item) => {
    if (!isRecord(item) || !sameKeys(item, [
      "committed_prefix_hash",
      "quarantine_basename",
      "quarantine_hash",
      "source_basename",
      "source_hash"
    ])) throw new Error("Invalid pending ledger recovery tail repair.");
    if (typeof item.source_basename !== "string" || !isCanonicalSegment(item.source_basename)) {
      throw new Error("Invalid pending ledger recovery tail source basename.");
    }
    const quarantineBasename = validateQuarantineBasename(item.quarantine_basename);
    return {
      source_basename: item.source_basename,
      quarantine_basename: quarantineBasename,
      source_hash: requiredHash3(item.source_hash, "tail source hash"),
      quarantine_hash: requiredHash3(item.quarantine_hash, "tail quarantine hash"),
      committed_prefix_hash: nullableHash(item.committed_prefix_hash, "committed prefix hash")
    };
  });
  const orphanFiles = validateOrphanFiles(value.orphan_files, "payload", (name) => PAYLOAD_BASENAME_PATTERN.test(name) || PAYLOAD_PUBLISH_TEMP_PATTERN.test(name));
  const ledgerOrphanFiles = validateOrphanFiles(value.ledger_orphan_files, "ledger", (name) => HEAD_PUBLISH_TEMP_PATTERN.test(name) || LEDGER_RECOVERY_TEMP_PATTERN.test(name) || RECOVERY_PENDING_TEMP_PATTERN.test(name));
  const erasedPayloadHashBatches = schemaVersion === 1 ? [validatePersistedArray(value.erased_payload_hashes, "erased payload hashes")] : validatePersistedArray(
    value.erased_payload_hash_batches,
    "erased payload hash batches"
  ).map((batch) => {
    const values = validatePersistedArray(batch, "erased payload hash batch");
    if (values.length === 0) {
      throw new Error("Invalid pending ledger recovery empty erased payload hash batch.");
    }
    return values;
  });
  const erasedPayloadHashes = erasedPayloadHashBatches.flat().map((hash2) => requiredHash3(hash2, "erased payload hash"));
  assertUnique(
    tailRepairs.map((item) => `${item.source_basename}:${item.source_hash}`),
    "tail source identities"
  );
  assertUnique(orphanFiles.map((item) => item.source_basename), "orphan source basenames");
  assertUnique(
    ledgerOrphanFiles.map((item) => item.source_basename),
    "ledger orphan source basenames"
  );
  assertUnique([
    ...tailRepairs.map((item) => item.quarantine_basename),
    ...orphanFiles.map((item) => item.quarantine_basename),
    ...ledgerOrphanFiles.map((item) => item.quarantine_basename)
  ], "quarantine basenames");
  assertUnique(erasedPayloadHashes, "erased payload hashes");
  const base = {
    base_head_sequence: baseHeadSequence,
    base_head_hash: baseHeadHash,
    base_head_segment: baseHeadSegment,
    recovery_event_hash: recoveryEventHash,
    tail_repairs: tailRepairs,
    orphan_files: orphanFiles,
    ledger_orphan_files: ledgerOrphanFiles
  };
  return schemaVersion === 1 ? {
    ...base,
    schema_version: 1,
    erased_payload_hashes: erasedPayloadHashes
  } : {
    ...base,
    schema_version: 2,
    erased_payload_hash_batches: erasedPayloadHashBatches.map((batch) => batch.map((hash2) => requiredHash3(hash2, "erased payload hash")))
  };
}
function validateOrphanFiles(value, directoryLabel, allowedName) {
  return validateArray(value, `${directoryLabel} orphan files`).map((item) => {
    if (!isRecord(item) || !sameKeys(item, [
      "content_hash",
      "quarantine_basename",
      "source_basename"
    ])) throw new Error(`Invalid pending ledger recovery ${directoryLabel} orphan file.`);
    if (typeof item.source_basename !== "string" || !isSafeBasename(item.source_basename) || !allowedName(item.source_basename)) {
      throw new Error(`Invalid pending ledger recovery ${directoryLabel} orphan basename.`);
    }
    return {
      source_basename: item.source_basename,
      quarantine_basename: validateQuarantineBasename(item.quarantine_basename),
      content_hash: requiredHash3(item.content_hash, "orphan content hash")
    };
  });
}
function validateArray(value, label) {
  if (!Array.isArray(value) || value.length > MAX_PENDING_ACTIONS) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}
function validatePersistedArray(value, label) {
  if (!Array.isArray(value) || value.length > MAX_PERSISTED_ARRAY_ITEMS) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}
function validateQuarantineBasename(value) {
  if (typeof value !== "string" || !QUARANTINE_PATTERN.test(value) || !isSafeBasename(value)) {
    throw new Error("Invalid pending ledger recovery quarantine basename.");
  }
  return value;
}
function requiredHash3(value, label) {
  if (typeof value !== "string" || !HASH_PATTERN3.test(value)) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}
function nullableHash(value, label) {
  return value === null ? null : requiredHash3(value, label);
}
function isCanonicalSegment(name) {
  const match = SEGMENT_PATTERN.exec(name);
  if (!match) return false;
  const number3 = Number(match[1]);
  return Number.isSafeInteger(number3) && number3 > 0 && name === `events-${String(number3).padStart(6, "0")}.jsonl`;
}
function isSafeBasename(name) {
  return name.length > 0 && name.length <= 255 && basename2(name) === name && !name.includes("/") && !name.includes("\\");
}
function sameKeys(value, expected) {
  return Object.keys(value).sort().join("\0") === [...expected].sort().join("\0");
}
function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function assertUnique(values, label) {
  if (new Set(values).size !== values.length) {
    throw new Error(`Invalid pending ledger recovery duplicate ${label}.`);
  }
}
async function retryWindowsOperation2(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error2) {
      if (!isTransientWindowsContention4(error2) || attempt >= WINDOWS_RETRY_LIMIT2 - 1) throw error2;
      await delay4(WINDOWS_RETRY_MS2);
    }
  }
}
function containedPath2(root, ...parts) {
  const target = resolve4(root, ...parts);
  const relativePath = relative3(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep3}`) || isAbsolute3(relativePath)) {
    throw new Error("Recovery journal path escapes its storage root.");
  }
  return target;
}
function isUnsupportedWindowsDirectorySyncError3(error2) {
  return process.platform === "win32" && error2 instanceof Error && "code" in error2 && typeof error2.code === "string" && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES3.has(error2.code);
}
function isTransientWindowsContention4(error2) {
  return process.platform === "win32" && ["EACCES", "EBUSY", "EPERM"].includes(
    error2?.code ?? ""
  );
}
function isNodeError4(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function safeMessage(error2) {
  const code = error2 instanceof Error && "code" in error2 && typeof error2.code === "string" ? error2.code : "UNKNOWN";
  return code.slice(0, 32);
}

// src/kernel/recovery.ts
var HASH_PATTERN4 = /^[0-9a-f]{64}$/;
var SEGMENT_PATTERN2 = /^events-([0-9]{6,})\.jsonl$/;
var QUARANTINE_PATTERN2 = /^q-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.bin$/;
var MAX_RECOVERY_TEMPORARIES = 1024;
var MAX_RECOVERY_QUARANTINE_NAMES = 64;
var WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES4 = /* @__PURE__ */ new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
async function recoverLedgerForWrite(store) {
  const snapshot2 = await store.readVerifiedCommittedSnapshot();
  const { head, events } = snapshot2;
  const paths = recoveryPaths(store.project_storage_root);
  let pending = await readPendingRecovery(store.project_storage_root);
  if (pending?.recovery_event_hash !== null && pending?.recovery_event_hash === (head?.event_hash ?? null)) {
    await assertCommittedRecoveryEvent(pending, head, events, store);
    await clearPendingRecovery(store.project_storage_root);
    return emptyRecoveryResult(head);
  }
  if (pending) {
    assertPendingBaseHead(pending, head);
    await assertPendingRecoveryAuthority(pending, events, store);
  }
  if (pending?.recovery_event_hash) {
    pending = { ...pending, recovery_event_hash: null };
    await writePendingRecovery(store.project_storage_root, pending);
    await store.runRecoveryFailpoint("after_recovery_pending_sync");
  }
  const discovered = await discoverPendingRecovery(paths, head, events, store, pending);
  if (!discovered) return emptyRecoveryResult(head);
  if (!pending || canonicalPending(discovered) !== canonicalPending(pending)) {
    pending = discovered;
    await writePendingRecovery(store.project_storage_root, pending);
    await store.runRecoveryFailpoint("after_recovery_pending_sync");
  } else {
    pending = discovered;
  }
  await executePendingRecovery(paths, pending, store);
  return {
    recovered: true,
    restored_head: head,
    quarantined_paths: [
      ...pending.tail_repairs.map((repair) => repair.quarantine_basename),
      ...pending.orphan_files.map((orphan) => orphan.quarantine_basename),
      ...pending.ledger_orphan_files.map((orphan) => orphan.quarantine_basename)
    ],
    removed_orphan_payloads: pending.orphan_files.map(({ source_basename }) => /^([0-9a-f]{64})\.json$/.exec(source_basename)?.[1]).filter((hash2) => Boolean(hash2)),
    completed_erasure_hashes: pendingErasedPayloadHashes(pending),
    pending_recovery: pending
  };
}
async function armPendingRecoveryEvent(root, eventHash) {
  assertPayloadHash(eventHash);
  const pending = await readPendingRecovery(root);
  if (!pending) throw new Error("Pending ledger recovery disappeared before head commit.");
  await writePendingRecovery(root, { ...pending, recovery_event_hash: eventHash });
}
async function completePendingRecovery(root, eventHash) {
  assertPayloadHash(eventHash);
  const pending = await readPendingRecovery(root);
  if (!pending || pending.recovery_event_hash !== eventHash) {
    throw new Error("Pending ledger recovery does not match the committed recovery event.");
  }
  await clearPendingRecovery(root);
}
async function discoverPendingRecovery(paths, head, events, store, existing) {
  const tailRepairs = [...existing?.tail_repairs ?? []];
  const tailSources = new Set(tailRepairs.map((repair) => `${repair.source_basename}:${repair.source_hash}`));
  for (const repair of await discoverTailRepairs(paths, head)) {
    const sourceBasename = basename3(repair.source);
    const sourceHash = hashRecoveryBytes(Buffer.concat([
      repair.committed_prefix ?? Buffer.alloc(0),
      repair.quarantine_bytes
    ]));
    const sourceIdentity = `${sourceBasename}:${sourceHash}`;
    if (tailSources.has(sourceIdentity)) continue;
    const quarantineBasename = quarantineName();
    tailRepairs.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineBasename,
      source_hash: sourceHash,
      quarantine_hash: hashRecoveryBytes(repair.quarantine_bytes),
      committed_prefix_hash: repair.committed_prefix === null ? null : hashRecoveryBytes(repair.committed_prefix)
    });
    tailSources.add(sourceIdentity);
  }
  const orphanFiles = [...existing?.orphan_files ?? []];
  const orphanBySource = new Set(orphanFiles.map((orphan) => orphan.source_basename));
  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  for (const hash2 of await listPayloadHashes(paths)) {
    if (referencedPayloads.has(hash2)) continue;
    const sourceBasename = `${hash2}.json`;
    if (orphanBySource.has(sourceBasename)) continue;
    const source = containedPath3(paths.root, "payloads", sourceBasename);
    const bytes = await readRegularFile(source, `orphan payload ${hash2}`);
    orphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    orphanBySource.add(sourceBasename);
  }
  const ledgerOrphanFiles = [...existing?.ledger_orphan_files ?? []];
  const ledgerOrphanBySource = new Set(
    ledgerOrphanFiles.map((orphan) => orphan.source_basename)
  );
  const temporaryFiles = await listInternalTemporaryFiles(paths);
  for (const sourceBasename of temporaryFiles.payloads) {
    if (orphanBySource.has(sourceBasename)) continue;
    const source = containedPath3(paths.root, "payloads", sourceBasename);
    const bytes = await readRegularFile(source, `payload temporary ${sourceBasename}`);
    orphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    orphanBySource.add(sourceBasename);
  }
  for (const sourceBasename of temporaryFiles.ledger) {
    if (ledgerOrphanBySource.has(sourceBasename)) continue;
    const source = containedPath3(paths.root, "ledger", sourceBasename);
    const bytes = await readRegularFile(source, `ledger temporary ${sourceBasename}`);
    ledgerOrphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    ledgerOrphanBySource.add(sourceBasename);
  }
  const erasureState = await collectCommittedErasureState(store, events);
  const erasedPayloadHashes = new Set(
    existing ? pendingErasedPayloadHashes(existing) : []
  );
  for (const hash2 of erasureState.erased_payload_hashes) {
    const target = containedPath3(paths.root, "payloads", `${hash2}.json`);
    if (await regularFileExists(target, `committed erasure ${hash2}`)) {
      erasedPayloadHashes.add(hash2);
    }
  }
  if (tailRepairs.length === 0 && orphanFiles.length === 0 && ledgerOrphanFiles.length === 0 && erasedPayloadHashes.size === 0) {
    return null;
  }
  return pendingRecoveryWithErasedPayloadHashes({
    base_head_sequence: head?.sequence ?? 0,
    base_head_hash: head?.event_hash ?? null,
    base_head_segment: head?.segment ?? null,
    recovery_event_hash: null,
    tail_repairs: tailRepairs,
    orphan_files: orphanFiles,
    ledger_orphan_files: ledgerOrphanFiles
  }, [...erasedPayloadHashes].sort());
}
async function executePendingRecovery(paths, pending, store) {
  for (const repair of pending.tail_repairs) {
    await executeTailRepair(paths, pending, repair, store);
  }
  for (const orphan of pending.orphan_files) {
    await executeOrphanRemoval(paths, paths.payloads, orphan, store);
  }
  for (const orphan of pending.ledger_orphan_files) {
    await executeOrphanRemoval(paths, paths.ledger, orphan, store);
  }
  for (const hash2 of pendingErasedPayloadHashes(pending)) {
    const target = containedPath3(paths.root, "payloads", `${hash2}.json`);
    if (!await regularFileExists(target, `committed erasure ${hash2}`)) continue;
    await removePublishedFile(target, paths.payloads, `committed erasure ${hash2}`);
    await store.runRecoveryFailpoint("after_recovery_erasure");
  }
}
async function executeTailRepair(paths, pending, repair, store) {
  const source = containedPath3(paths.root, "ledger", repair.source_basename);
  const bytes = await readRegularFileOrNull(source, `tail segment ${repair.source_basename}`);
  if (bytes === null) {
    await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
    return;
  }
  const currentHash = hashRecoveryBytes(bytes);
  if (repair.committed_prefix_hash !== null && currentHash === repair.committed_prefix_hash) {
    await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
    return;
  }
  if (repair.committed_prefix_hash !== null && currentHash !== repair.source_hash) {
    const currentSplit = splitPendingTail(bytes, pending, repair.source_basename);
    if (currentSplit.prefix !== null && hashRecoveryBytes(currentSplit.prefix) === repair.committed_prefix_hash) {
      await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
      return;
    }
  }
  if (currentHash !== repair.source_hash) {
    throw new Error(`RECOVERY_TAIL_CHANGED:${repair.source_basename}`);
  }
  const split = splitPendingTail(bytes, pending, repair.source_basename);
  if (hashRecoveryBytes(split.quarantine) !== repair.quarantine_hash) {
    throw new Error(`RECOVERY_TAIL_HASH_MISMATCH:${repair.source_basename}`);
  }
  if (repair.committed_prefix_hash !== null && (split.prefix === null || hashRecoveryBytes(split.prefix) !== repair.committed_prefix_hash)) {
    throw new Error(`RECOVERY_PREFIX_HASH_MISMATCH:${repair.source_basename}`);
  }
  await ensureQuarantineFile(
    paths,
    repair.quarantine_basename,
    split.quarantine,
    repair.quarantine_hash
  );
  await store.runRecoveryFailpoint("after_recovery_quarantine_sync");
  if (split.prefix === null) {
    await removeWholeTailSegment(paths, source);
  } else {
    await replaceWithCommittedPrefix(paths, source, split.prefix);
  }
  await store.runRecoveryFailpoint("after_recovery_tail_repair");
}
async function executeOrphanRemoval(paths, parent, orphan, store) {
  const source = containedPath3(parent, orphan.source_basename);
  const bytes = await readRegularFileOrNull(source, `orphan file ${orphan.source_basename}`);
  if (bytes === null) {
    await assertQuarantineFile(paths, orphan.quarantine_basename, orphan.content_hash);
    return;
  }
  if (hashRecoveryBytes(bytes) !== orphan.content_hash) {
    throw new Error(`RECOVERY_ORPHAN_CHANGED:${orphan.source_basename}`);
  }
  await ensureQuarantineFile(paths, orphan.quarantine_basename, bytes, orphan.content_hash);
  await store.runRecoveryFailpoint("after_recovery_quarantine_sync");
  await removePublishedFile(source, parent, `orphan file ${orphan.source_basename}`);
  await store.runRecoveryFailpoint("after_recovery_orphan_removal");
}
function splitPendingTail(bytes, pending, sourceBasename) {
  const sourceNumber = segmentNumber(sourceBasename);
  const headNumber = pending.base_head_segment === null ? null : segmentNumber(pending.base_head_segment);
  if (sourceNumber === null || pending.base_head_segment !== null && headNumber === null) {
    throw new Error(`RECOVERY_SEGMENT_NAME_INVALID:${sourceBasename}`);
  }
  if (headNumber === null || sourceNumber > headNumber) {
    return { prefix: null, quarantine: bytes };
  }
  if (sourceNumber !== headNumber) {
    throw new Error(`RECOVERY_SEGMENT_ORDER_INVALID:${sourceBasename}`);
  }
  const committedRecords = (pending.base_head_sequence - 1) % LEDGER_SEGMENT_EVENT_LIMIT + 1;
  const prefixLength = byteOffsetAfterNewlines(bytes, committedRecords);
  if (prefixLength === null) throw new Error(`RECOVERY_COMMITTED_PREFIX_MISSING:${sourceBasename}`);
  return {
    prefix: bytes.subarray(0, prefixLength),
    quarantine: bytes.subarray(prefixLength)
  };
}
async function ensureQuarantineFile(paths, name, bytes, expectedHash) {
  await mkdir5(paths.quarantine, { recursive: true });
  const target = containedPath3(paths.root, "quarantine", name);
  try {
    await writeSyncedFile(target, bytes, "wx", `quarantine file ${name}`);
    await syncDirectory2(paths.quarantine);
  } catch (error2) {
    if (!isNodeErrorWithCause(error2, "EEXIST")) throw error2;
  }
  await assertQuarantineFile(paths, name, expectedHash);
}
async function assertQuarantineFile(paths, name, expectedHash) {
  const target = containedPath3(paths.root, "quarantine", name);
  const bytes = await readRegularFile(target, `quarantine file ${name}`);
  if (hashRecoveryBytes(bytes) !== expectedHash) {
    throw new Error(`RECOVERY_QUARANTINE_HASH_MISMATCH:${name}`);
  }
}
async function readRegularFile(path, label) {
  const bytes = await readRegularFileOrNull(path, label);
  if (bytes === null) throw new Error(`RECOVERY_FILE_MISSING:${basename3(path)}`);
  return bytes;
}
async function readRegularFileOrNull(path, label) {
  let metadata;
  try {
    metadata = await lstat5(path);
  } catch (error2) {
    if (isNodeError5(error2, "ENOENT")) return null;
    throw new Error(`Failed to inspect ${label}: ${safeErrorCode2(error2)}`, { cause: error2 });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error(`RECOVERY_FILE_NOT_REGULAR:${basename3(path)}`);
  }
  try {
    return await readFile5(path);
  } catch (error2) {
    throw new Error(`Failed to read ${label}: ${safeErrorCode2(error2)}`, { cause: error2 });
  }
}
async function regularFileExists(path, label) {
  let metadata;
  try {
    metadata = await lstat5(path);
  } catch (error2) {
    if (isNodeError5(error2, "ENOENT")) return false;
    throw new Error(`Failed to inspect ${label}: ${safeErrorCode2(error2)}`, { cause: error2 });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error(`RECOVERY_FILE_NOT_REGULAR:${basename3(path)}`);
  }
  return true;
}
function assertPendingBaseHead(pending, head) {
  if (pending.base_head_sequence !== (head?.sequence ?? 0) || pending.base_head_hash !== (head?.event_hash ?? null) || pending.base_head_segment !== (head?.segment ?? null)) {
    throw new Error("PENDING_RECOVERY_HEAD_MISMATCH");
  }
}
function emptyRecoveryResult(head) {
  return {
    recovered: false,
    restored_head: head,
    quarantined_paths: [],
    removed_orphan_payloads: [],
    completed_erasure_hashes: [],
    pending_recovery: null
  };
}
function canonicalPending(pending) {
  return JSON.stringify(pending);
}
function recoveryEventPayload(pending) {
  const quarantineNames = [
    ...pending.tail_repairs.map((repair) => repair.quarantine_basename),
    ...pending.orphan_files.map((orphan) => orphan.quarantine_basename),
    ...pending.ledger_orphan_files.map((orphan) => orphan.quarantine_basename)
  ];
  const boundedNames = quarantineNames.slice(0, MAX_RECOVERY_QUARANTINE_NAMES);
  return {
    quarantined_count: quarantineNames.length,
    quarantined_files: boundedNames,
    quarantined_files_truncated: quarantineNames.length > boundedNames.length,
    removed_orphan_payload_count: pending.orphan_files.filter(({ source_basename }) => /^([0-9a-f]{64})\.json$/.test(source_basename)).length,
    completed_erasure_count: pendingErasedPayloadHashes(pending).length
  };
}
async function assertCommittedRecoveryEvent(pending, head, events, store) {
  const event = events.at(-1);
  const baseEvents = events.slice(0, -1);
  const baseEvent = baseEvents.at(-1);
  if (!head || !event || event.event_hash !== head.event_hash || event.event_hash !== pending.recovery_event_hash || event.event_type !== "ledger_recovered" || event.sequence !== pending.base_head_sequence + 1 || event.previous_event_hash !== pending.base_head_hash || (baseEvent?.event_hash ?? null) !== pending.base_head_hash || (baseEvent?.sequence ?? 0) !== pending.base_head_sequence || segmentNameForSequence(pending.base_head_sequence) !== pending.base_head_segment) {
    throw new Error("PENDING_RECOVERY_EVENT_MISMATCH");
  }
  await assertPendingRecoveryAuthority(pending, baseEvents, store);
  const envelope = await store.readPayload(event.payload_hash);
  if (canonicalJson(envelope.value) !== canonicalJson(recoveryEventPayload(pending))) {
    throw new Error("PENDING_RECOVERY_EVENT_MISMATCH");
  }
}
async function assertPendingRecoveryAuthority(pending, events, store) {
  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  for (const orphan of pending.orphan_files) {
    const payloadMatch = /^([0-9a-f]{64})\.json$/.exec(orphan.source_basename);
    if (payloadMatch && referencedPayloads.has(payloadMatch[1])) {
      throw new Error("PENDING_RECOVERY_UNAUTHORIZED:payload");
    }
  }
  const erased = new Set(
    (await collectCommittedErasureState(store, events)).erased_payload_hashes
  );
  if (pendingErasedPayloadHashes(pending).some((hash2) => !erased.has(hash2))) {
    throw new Error("PENDING_RECOVERY_UNAUTHORIZED:erasure");
  }
  const headSegmentNumber = pending.base_head_segment === null ? null : segmentNumber(pending.base_head_segment);
  for (const repair of pending.tail_repairs) {
    const sourceNumber = segmentNumber(repair.source_basename);
    const authorized = sourceNumber !== null && (headSegmentNumber === null ? repair.committed_prefix_hash === null : sourceNumber === headSegmentNumber ? repair.committed_prefix_hash !== null : sourceNumber > headSegmentNumber && repair.committed_prefix_hash === null);
    if (!authorized) throw new Error("PENDING_RECOVERY_UNAUTHORIZED:tail");
  }
}
function segmentNameForSequence(sequence) {
  if (sequence === 0) return null;
  const number3 = Math.ceil(sequence / LEDGER_SEGMENT_EVENT_LIMIT);
  return `events-${String(number3).padStart(6, "0")}.jsonl`;
}
function quarantineName() {
  const name = `q-${randomUUID5()}.bin`;
  if (!QUARANTINE_PATTERN2.test(name)) throw new Error("Unsafe quarantine filename generated.");
  return name;
}
async function collectCommittedErasureState(store, events) {
  const tombstones = events.filter((event) => event.event_type === "mutation_erased");
  const tombstonePayloadHashes = new Set(tombstones.map((event) => event.payload_hash));
  const erased = /* @__PURE__ */ new Set();
  for (const event of tombstones) {
    const envelope = await store.readPayload(event.payload_hash);
    const authorized = await authorizeErasurePayload({
      project_id: event.project_id,
      erasure_sequence: event.sequence,
      events,
      payload: envelope.value,
      load_payload: async (hash2) => (await store.readPayload(hash2)).value,
      allow_missing_authorized_payloads: true
    });
    for (const hash2 of authorized.erased_payload_hashes) erased.add(hash2);
  }
  return {
    erased_payload_hashes: [...erased],
    tombstone_payload_hashes: tombstonePayloadHashes
  };
}
function validateErasedPayloadHashes(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:payload must be an object");
  }
  const payload = value;
  const hashes = payload.erased_payload_hashes;
  if (!Array.isArray(hashes) || hashes.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:erased_payload_hashes must contain 1-${MAX_ARRAY_ITEMS} hashes`
    );
  }
  const unique = /* @__PURE__ */ new Set();
  for (const hash2 of hashes) {
    assertErasedPayloadHash(hash2);
    if (unique.has(hash2)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hashes must be unique");
    }
    unique.add(hash2);
  }
  for (const hash2 of terminalPayloadHashes(payload.tombstone)) unique.add(hash2);
  if (unique.size === 0) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:at least one erased payload hash is required");
  }
  return [...unique];
}
function terminalPayloadHashes(value) {
  if (value === void 0) return [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone must be an object");
  }
  const terminals = value.decision_terminals;
  if (terminals === void 0) return [];
  if (!Array.isArray(terminals) || terminals.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:decision_terminals must contain 0-${MAX_ARRAY_ITEMS} entries`
    );
  }
  const hashes = [];
  for (const value2 of terminals) {
    if (!value2 || typeof value2 !== "object" || Array.isArray(value2)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:decision terminal must be an object");
    }
    const terminal = value2;
    assertErasedPayloadHash(terminal.decision_payload_hash);
    hashes.push(terminal.decision_payload_hash);
    if (terminal.proposal_payload_hash !== null && terminal.proposal_payload_hash !== void 0) {
      assertErasedPayloadHash(terminal.proposal_payload_hash);
      hashes.push(terminal.proposal_payload_hash);
    }
  }
  return hashes;
}
function assertErasedPayloadHash(value) {
  if (typeof value !== "string" || !HASH_PATTERN4.test(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hash is invalid");
  }
}
function isMissingErasedPayloadError(error2, hash2) {
  return error2 instanceof Error && error2.message === `PAYLOAD_NOT_FOUND:${hash2}`;
}
function assertPayloadHash(hash2) {
  if (!HASH_PATTERN4.test(hash2)) throw new Error(`Invalid payload hash: ${hash2}.`);
}
async function discoverTailRepairs(paths, head) {
  let entries;
  try {
    entries = await readdir3(paths.ledger, { withFileTypes: true });
  } catch (error2) {
    if (isNodeError5(error2, "ENOENT")) return [];
    throw new Error(`Failed to list ledger recovery segments: ${safeErrorCode2(error2)}`, {
      cause: error2
    });
  }
  const segments = entries.map((entry) => ({ entry, number: segmentNumber(entry.name) })).filter((item) => item.number !== null).sort((left, right) => left.number - right.number);
  const headSegmentNumber = head ? segmentNumber(head.segment) : null;
  if (head && headSegmentNumber === null) {
    throw new Error(`RECOVERY_HEAD_SEGMENT_INVALID:${head.segment}`);
  }
  const repairs = [];
  for (const { entry, number: number3 } of segments) {
    if (!entry.isFile()) {
      throw new Error(`RECOVERY_SEGMENT_NOT_FILE:${entry.name}`);
    }
    if (headSegmentNumber !== null && number3 < headSegmentNumber) continue;
    const source = containedPath3(paths.root, "ledger", entry.name);
    const bytes = await readFile5(source);
    if (headSegmentNumber === null || number3 > headSegmentNumber) {
      repairs.push({ source, quarantine_bytes: bytes, committed_prefix: null });
      continue;
    }
    const committedRecords = (head.sequence - 1) % LEDGER_SEGMENT_EVENT_LIMIT + 1;
    const prefixLength = byteOffsetAfterNewlines(bytes, committedRecords);
    if (prefixLength === null) {
      throw new Error(`RECOVERY_COMMITTED_PREFIX_MISSING:${entry.name}`);
    }
    if (prefixLength < bytes.length) {
      repairs.push({
        source,
        quarantine_bytes: bytes.subarray(prefixLength),
        committed_prefix: bytes.subarray(0, prefixLength)
      });
    }
  }
  return repairs;
}
async function listPayloadHashes(paths) {
  let entries;
  try {
    entries = await readdir3(paths.payloads, { withFileTypes: true });
  } catch (error2) {
    if (isNodeError5(error2, "ENOENT")) return [];
    throw new Error(`Failed to list payloads during recovery: ${safeErrorCode2(error2)}`, {
      cause: error2
    });
  }
  const hashes = [];
  for (const entry of entries) {
    const match = /^([0-9a-f]{64})\.json$/.exec(entry.name);
    if (!match) continue;
    if (!entry.isFile()) throw new Error(`RECOVERY_PAYLOAD_NOT_FILE:${entry.name}`);
    hashes.push(match[1]);
  }
  return hashes.sort();
}
async function listInternalTemporaryFiles(paths) {
  const payloads = await listMatchingTemporaries(
    paths.payloads,
    [PAYLOAD_PUBLISH_TEMP_PATTERN]
  );
  const ledger = await listMatchingTemporaries(
    paths.ledger,
    [
      HEAD_PUBLISH_TEMP_PATTERN,
      LEDGER_RECOVERY_TEMP_PATTERN,
      RECOVERY_PENDING_TEMP_PATTERN
    ]
  );
  if (payloads.length + ledger.length > MAX_RECOVERY_TEMPORARIES) {
    throw new Error("RECOVERY_TEMP_LIMIT_EXCEEDED");
  }
  return { payloads, ledger };
}
async function listMatchingTemporaries(directory, patterns) {
  let entries;
  try {
    entries = await readdir3(directory, { withFileTypes: true });
  } catch (error2) {
    if (isNodeError5(error2, "ENOENT")) return [];
    throw new Error(`Failed to list recovery temporaries in ${basename3(directory)}: ${safeErrorCode2(error2)}`, {
      cause: error2
    });
  }
  const names = [];
  for (const entry of entries) {
    if (!patterns.some((pattern) => pattern.test(entry.name))) continue;
    if (!entry.isFile() || entry.isSymbolicLink()) {
      throw new Error(`RECOVERY_TEMP_NOT_REGULAR:${entry.name.slice(0, 255)}`);
    }
    names.push(entry.name);
    if (names.length > MAX_RECOVERY_TEMPORARIES) {
      throw new Error("RECOVERY_TEMP_LIMIT_EXCEEDED");
    }
  }
  return names.sort();
}
async function replaceWithCommittedPrefix(paths, target, prefix) {
  const temporary = containedPath3(
    paths.root,
    "ledger",
    `.recovery-${process.pid}-${randomUUID5()}.tmp`
  );
  let primaryError;
  try {
    await writeSyncedFile(temporary, prefix, "wx", `ledger recovery temporary ${basename3(target)}`);
    await rename5(temporary, target);
    await syncDirectory2(paths.ledger);
    return;
  } catch (error2) {
    primaryError = error2;
  }
  try {
    await rm5(temporary, { force: true });
  } catch (cleanupError) {
    throw new Error(
      `Failed to restore committed prefix for ${basename3(target)}: ${safeErrorCode2(primaryError)}; temporary cleanup failed: ${safeErrorCode2(cleanupError)}`,
      { cause: primaryError }
    );
  }
  throw new Error(
    `Failed to restore committed prefix for ${basename3(target)}: ${safeErrorCode2(primaryError)}`,
    { cause: primaryError }
  );
}
async function removeWholeTailSegment(paths, target) {
  await removePublishedFile(target, paths.ledger, `uncommitted segment ${basename3(target)}`);
}
async function removePublishedFile(target, parent, label) {
  try {
    await rm5(target);
    await syncDirectory2(parent);
  } catch (error2) {
    throw new Error(`Failed to remove ${label}: ${safeErrorCode2(error2)}`, { cause: error2 });
  }
}
async function writeSyncedFile(path, bytes, flags, label) {
  let handle;
  let primaryError;
  try {
    handle = await open4(path, flags);
    await handle.writeFile(bytes);
    await handle.sync();
  } catch (error2) {
    primaryError = error2;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (cleanupError) {
      if (primaryError) {
        throw new Error(
          `Failed to write ${label}: ${safeErrorCode2(primaryError)}; close failed: ${safeErrorCode2(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw new Error(`Failed to close ${label}: ${safeErrorCode2(cleanupError)}`, {
        cause: cleanupError
      });
    }
  }
  if (primaryError) {
    throw new Error(`Failed to write ${label}: ${safeErrorCode2(primaryError)}`, {
      cause: primaryError
    });
  }
}
async function syncDirectory2(path) {
  let handle;
  let primaryError;
  try {
    handle = await open4(path, "r");
    await handle.sync();
  } catch (error2) {
    if (!isUnsupportedWindowsDirectorySyncError4(error2)) primaryError = error2;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (cleanupError) {
      if (primaryError) {
        throw new Error(
          `Failed to sync recovery directory ${basename3(path)}: ${safeErrorCode2(primaryError)}; close failed: ${safeErrorCode2(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw cleanupError;
    }
  }
  if (primaryError) {
    throw new Error(`Failed to sync recovery directory ${basename3(path)}: ${safeErrorCode2(primaryError)}`, {
      cause: primaryError
    });
  }
}
function byteOffsetAfterNewlines(bytes, count) {
  let seen = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    if (bytes[index] !== 10) continue;
    seen += 1;
    if (seen === count) return index + 1;
  }
  return null;
}
function segmentNumber(name) {
  const match = SEGMENT_PATTERN2.exec(name);
  if (!match) return null;
  const number3 = Number(match[1]);
  if (!Number.isSafeInteger(number3) || number3 <= 0) return null;
  return name === `events-${String(number3).padStart(6, "0")}.jsonl` ? number3 : null;
}
function recoveryPaths(root) {
  const resolved = resolve5(root);
  return {
    root: resolved,
    ledger: containedPath3(resolved, "ledger"),
    payloads: containedPath3(resolved, "payloads"),
    quarantine: containedPath3(resolved, "quarantine")
  };
}
function containedPath3(root, ...parts) {
  const target = resolve5(root, ...parts);
  const relativePath = relative4(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep4}`) || isAbsolute4(relativePath)) {
    throw new Error("Recovery path escapes the project storage root.");
  }
  return target;
}
function isUnsupportedWindowsDirectorySyncError4(error2) {
  return process.platform === "win32" && error2 instanceof Error && "code" in error2 && typeof error2.code === "string" && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES4.has(error2.code);
}
function isNodeError5(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function isNodeErrorWithCause(error2, code) {
  let current = error2;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if ("code" in current && current.code === code) return true;
    current = current.cause;
  }
  return false;
}
function safeErrorCode2(error2) {
  return error2 instanceof Error && "code" in error2 && typeof error2.code === "string" ? error2.code.slice(0, 32) : "UNKNOWN";
}

// src/kernel/reducers.ts
var GENE_KINDS = /* @__PURE__ */ new Set([
  "hard_constraint",
  "contract",
  "decision",
  "invariant",
  "preference"
]);
var GENE_STATUSES = /* @__PURE__ */ new Set([
  "active",
  "recessive",
  "superseded",
  "revoked",
  "erased"
]);
var PROPOSAL_ACTIONS = /* @__PURE__ */ new Set([
  "introduce",
  "supersede",
  "revoke",
  "erase"
]);
var RELATIONSHIP_TYPES = /* @__PURE__ */ new Set([
  "extends",
  "compatible_with",
  "conflicts_with",
  "supersedes"
]);
var DECISION_OUTCOMES = /* @__PURE__ */ new Set([
  "accepted",
  "rejected",
  "superseded",
  "revoked"
]);
var KernelReductionError = class extends Error {
  constructor(code, event, detail, options) {
    super(`${code}:${event.event_type}:${event.event_id}:${detail}`, options);
    this.code = code;
    this.event = event;
  }
  code;
  event;
};
async function reduceKernelState(events, loadPayload) {
  const parsedErasurePayloads = [];
  const tombstonePayloadHashes = new Set(
    events.filter((event) => event.event_type === "mutation_erased").map((event) => event.payload_hash)
  );
  const erasedPayloadHashes = /* @__PURE__ */ new Set();
  for (const event of events) {
    if (event.event_type !== "mutation_erased") continue;
    let payload;
    try {
      payload = parseErasurePayload(await loadPayload(event.payload_hash));
      if (payload.erased_payload_hashes.includes(event.payload_hash)) {
        throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payload cannot erase itself");
      }
      for (const hash2 of payload.erased_payload_hashes) {
        if (tombstonePayloadHashes.has(hash2)) {
          throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payloads cannot be erased");
        }
        erasedPayloadHashes.add(hash2);
      }
    } catch (error2) {
      throw invalidPayload(event, error2);
    }
    parsedErasurePayloads.push({ event, payload });
  }
  const erasures = [];
  for (const { event, payload } of parsedErasurePayloads) {
    try {
      const boundProposal = await bindErasureProposal(
        events,
        event,
        payload,
        erasedPayloadHashes,
        loadPayload
      );
      erasures.push({
        event,
        proposal_event: boundProposal.event,
        proposal: boundProposal.proposal,
        payload,
        decision_terminals: bindDecisionTerminals(events, event, payload)
      });
    } catch (error2) {
      throw invalidPayload(event, error2);
    }
  }
  const state = emptyKernelState();
  for (const event of events) {
    if (event.event_type === "mutation_erased") continue;
    if (erasedPayloadHashes.has(event.payload_hash)) continue;
    let payload;
    try {
      payload = await loadPayload(event.payload_hash);
    } catch (error2) {
      throw invalidPayload(event, error2);
    }
    applyEvent(state, event, payload, erasures);
  }
  for (const erasure of erasures) applyErasure(state, erasure, events);
  return state;
}
function emptyKernelState() {
  return {
    project_id: null,
    genotype: {
      genes: /* @__PURE__ */ new Map(),
      proposals: /* @__PURE__ */ new Map(),
      decided_proposal_ids: /* @__PURE__ */ new Set()
    },
    phenotype: {
      observations: /* @__PURE__ */ new Map(),
      candidates: /* @__PURE__ */ new Map()
    },
    erased_payload_hashes: /* @__PURE__ */ new Set()
  };
}
function applyEvent(state, event, payload, futureErasures) {
  try {
    switch (event.event_type) {
      case "project_initialized":
        recordProject(state, event, payload);
        return;
      case "observation_recorded":
        recordObservation(state, event, payload);
        return;
      case "legacy_imported":
        recordLegacyImport(state, event, payload);
        return;
      case "mutation_proposed":
        recordProposal(state, event, payload);
        return;
      case "mutation_accepted":
        acceptProposal(state, event, payload);
        return;
      case "mutation_rejected":
        rejectProposal(state, event, payload);
        return;
      case "mutation_superseded":
        supersedeProposal(state, event, payload, futureErasures);
        return;
      case "mutation_revoked":
        revokeProposal(state, event, payload);
        return;
      case "sensitive_payload_rejected":
      case "ledger_recovered":
        asRecord(payload, `${event.event_type} payload`);
        setProjectFromEvent(state, event);
        return;
      default:
        throw new KernelReductionError(
          "KERNEL_REDUCTION_UNKNOWN_EVENT",
          event,
          "unsupported committed event type"
        );
    }
  } catch (error2) {
    if (error2 instanceof KernelReductionError) throw error2;
    throw invalidPayload(event, error2);
  }
}
function recordProject(state, event, payload) {
  asRecord(payload, "project initialization payload");
  if (state.project_id !== null && state.project_id !== event.project_id) {
    throw new Error(`PROJECT_ID_CHANGED:${state.project_id}:${event.project_id}`);
  }
  state.project_id = event.project_id;
}
function recordObservation(state, event, payload) {
  const value = asRecord(payload, "observation payload");
  if ("observations" in value) {
    const observations = parseArray2(value.observations, "observations", parseObservation);
    const candidates = value.mutation_candidates === void 0 ? [] : parseArray2(value.mutation_candidates, "mutation candidates", parseMutationCandidate);
    for (const observation of observations) {
      if (state.phenotype.observations.has(observation.observation_id)) {
        throw new Error(`DUPLICATE_OBSERVATION:${observation.observation_id}`);
      }
      state.phenotype.observations.set(observation.observation_id, observation);
    }
    for (const candidate2 of candidates) {
      if (state.phenotype.candidates.has(candidate2.gene_id)) {
        throw new Error(`DUPLICATE_CANDIDATE:${candidate2.gene_id}`);
      }
      state.phenotype.candidates.set(candidate2.gene_id, candidate2);
    }
    setProjectFromEvent(state, event);
    return;
  }
  const item = "observation" in value ? parseObservation(value.observation) : compactObservation(value, event);
  if (state.phenotype.observations.has(item.observation_id)) {
    throw new Error(`DUPLICATE_OBSERVATION:${item.observation_id}`);
  }
  state.phenotype.observations.set(item.observation_id, item);
  setProjectFromEvent(state, event);
}
function compactObservation(value, event) {
  const summary = requiredString3(value.summary, "observation summary");
  return {
    observation_id: event.event_id,
    fact_type: optionalString(value.fact_type, "observation fact_type") ?? "observation",
    summary,
    paths: optionalStringArray(value.paths, "observation paths") ?? [],
    evidence_refs: [],
    git_anchor: event.git_anchor,
    created_event_id: event.event_id
  };
}
function recordLegacyImport(state, event, payload) {
  const value = asRecord(payload, "legacy import payload");
  const observations = parseArray2(value.observations, "legacy observations", parseObservation);
  const candidates = parseArray2(
    value.mutation_candidates ?? value.candidates,
    "legacy mutation candidates",
    parseMutationCandidate
  );
  for (const observation of observations) {
    if (state.phenotype.observations.has(observation.observation_id)) {
      throw new Error(`DUPLICATE_OBSERVATION:${observation.observation_id}`);
    }
    state.phenotype.observations.set(observation.observation_id, observation);
  }
  for (const candidate2 of candidates) {
    if (state.phenotype.candidates.has(candidate2.gene_id)) {
      throw new Error(`DUPLICATE_CANDIDATE:${candidate2.gene_id}`);
    }
    state.phenotype.candidates.set(candidate2.gene_id, candidate2);
  }
  setProjectFromEvent(state, event);
}
function recordProposal(state, event, payload) {
  const value = asRecord(payload, "proposal payload");
  const proposal = parseMutationProposal(value.proposal ?? payload);
  if (proposal.project_id !== event.project_id) {
    throw new Error(`PROPOSAL_PROJECT_MISMATCH:${proposal.proposal_id}`);
  }
  if (state.genotype.proposals.has(proposal.proposal_id)) {
    throw new Error(`DUPLICATE_PROPOSAL:${proposal.proposal_id}`);
  }
  state.genotype.proposals.set(proposal.proposal_id, {
    proposal,
    status: "proposed",
    payload_hashes: [event.payload_hash],
    decision_event_id: null
  });
  setProjectFromEvent(state, event);
}
function acceptProposal(state, event, payload) {
  const value = asRecord(payload, "acceptance payload");
  const proposalState = pendingProposal(state, value, "introduce");
  const gene = parseProjectGene(value.gene);
  assertCandidateMatches(proposalState.proposal, gene);
  if (state.genotype.genes.has(gene.gene_id)) throw new Error(`DUPLICATE_GENE:${gene.gene_id}`);
  const accepted = acceptedGene(gene, proposalState, event);
  state.genotype.genes.set(accepted.gene_id, accepted);
  decideProposal(state, proposalState, "accepted", event);
}
function rejectProposal(state, event, payload) {
  const value = asRecord(payload, "rejection payload");
  const proposalState = pendingProposal(state, value);
  decideProposal(state, proposalState, "rejected", event);
}
function supersedeProposal(state, event, payload, futureErasures) {
  const value = asRecord(payload, "supersession payload");
  const proposalState = pendingProposal(state, value, "supersede");
  const targetGeneId = requiredString3(value.target_gene_id, "supersession target_gene_id");
  if (targetGeneId !== proposalState.proposal.target_gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  let target = state.genotype.genes.get(targetGeneId);
  if (!target) {
    target = futureErasedAncestor(
      futureErasures,
      targetGeneId,
      proposalState.proposal.semantic_key,
      event.sequence
    );
    if (!target) throw new Error(`GENE_NOT_FOUND:${targetGeneId}`);
    state.genotype.genes.set(targetGeneId, target);
  }
  if (target.status === "revoked" || target.status === "erased") {
    throw new Error(`GENE_TERMINAL:${targetGeneId}:${target.status}`);
  }
  const successor = parseProjectGene(value.gene);
  assertCandidateMatches(proposalState.proposal, successor);
  if (state.genotype.genes.has(successor.gene_id)) {
    throw new Error(`DUPLICATE_GENE:${successor.gene_id}`);
  }
  target.status = "superseded";
  const accepted = acceptedGene(successor, proposalState, event);
  if (!accepted.lineage.parent_gene_ids.includes(targetGeneId)) {
    accepted.lineage.parent_gene_ids.push(targetGeneId);
  }
  state.genotype.genes.set(accepted.gene_id, accepted);
  decideProposal(state, proposalState, "superseded", event);
}
function futureErasedAncestor(erasures, geneId, semanticKey2, beforeSequence) {
  const matching = erasures.filter(({ event, payload, proposal_event }) => event.sequence > beforeSequence && proposal_event.sequence > beforeSequence && payload.gene_id === geneId && payload.semantic_key === semanticKey2).filter(({ proposal, payload }) => proposal.action === "erase" && proposal.target_gene_id === payload.gene_id && proposal.semantic_key === payload.semantic_key).filter(({ decision_terminals: terminals }) => terminals.some(({ terminal }) => terminal.gene_id === geneId && (terminal.action === "introduce" && terminal.outcome === "accepted" || terminal.action === "supersede" && terminal.outcome === "superseded")));
  if (matching.length === 0) return void 0;
  if (matching.length > 1) {
    throw new Error(`ERASURE_TOMBSTONE_AMBIGUOUS:${geneId}`);
  }
  const erasure = matching[0];
  return {
    gene_id: geneId,
    semantic_key: semanticKey2,
    kind: erasure.payload.tombstone.prior_kind ?? "preference",
    statement: "",
    scope: erasure.payload.tombstone.prior_scope,
    expression_predicates: { task_kinds: [], operations: [] },
    regulates: [],
    authority: {
      type: "project_policy",
      actor_ref: "erasure_tombstone",
      confirmation_ref: erasure.event.event_id
    },
    status: "superseded",
    lineage: {
      parent_gene_ids: [...erasure.payload.tombstone.superseded_gene_ids],
      relationships: [],
      payload_hashes: [...erasure.payload.erased_payload_hashes]
    },
    evidence_refs: [],
    git_anchor: erasure.event.git_anchor,
    created_event_id: erasure.event.event_id
  };
}
function revokeProposal(state, event, payload) {
  const value = asRecord(payload, "revocation payload");
  const proposalState = pendingProposal(state, value, "revoke");
  const targetGeneId = requiredString3(value.target_gene_id, "revocation target_gene_id");
  if (targetGeneId !== proposalState.proposal.target_gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  const target = state.genotype.genes.get(targetGeneId);
  if (!target) throw new Error(`GENE_NOT_FOUND:${targetGeneId}`);
  if (target.status === "revoked" || target.status === "erased") {
    throw new Error(`GENE_TERMINAL:${targetGeneId}:${target.status}`);
  }
  target.status = "revoked";
  decideProposal(state, proposalState, "revoked", event);
}
function applyErasure(state, erasure, events) {
  const { event, payload } = erasure;
  const proposalState = pendingProposal(state, {
    proposal_id: payload.proposal_id,
    proposal_hash: payload.proposal_hash
  }, "erase");
  const proposalTarget = proposalState.proposal.target_gene_id;
  if (proposalTarget === null || proposalTarget !== payload.gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  if (proposalState.proposal.semantic_key !== payload.semantic_key) {
    throw new Error(`PROPOSAL_SEMANTIC_KEY_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  const target = state.genotype.genes.get(payload.gene_id) ?? null;
  if (target && target.semantic_key !== payload.semantic_key) {
    throw new Error(`ERASURE_TOMBSTONE_TARGET_MISMATCH:${payload.gene_id}`);
  }
  assertProjectFromEvent(state, event);
  const terminalStates = erasure.decision_terminals.map(({
    terminal,
    decision_event,
    proposal_event
  }) => {
    if (terminal.proposal_id === payload.proposal_id) {
      throw new Error(`PROPOSAL_ALREADY_DECIDED:${terminal.proposal_id}:${terminal.outcome}`);
    }
    const existing = state.genotype.proposals.get(terminal.proposal_id);
    if (!existing) {
      if (!proposal_event || terminal.gene_id !== payload.gene_id) {
        throw new Error(
          `ERASURE_DECISION_TERMINAL_PROPOSAL_MISSING:${terminal.proposal_id}`
        );
      }
      const terminalState2 = restoreErasedTerminal(
        state,
        terminal,
        decision_event,
        proposal_event,
        payload
      );
      return { terminalState: terminalState2, terminal, decision_event, restored: true };
    }
    const terminalState = pendingProposal(state, {
      proposal_id: terminal.proposal_id,
      proposal_hash: terminal.proposal_hash
    });
    if (terminalState.proposal.action !== terminal.action) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_ACTION_MISMATCH:${terminal.proposal_id}`
      );
    }
    assertTerminalTargetsErasure(terminalState.proposal, payload);
    const proposalPrecedesDecision = events.some((candidate2) => candidate2.event_type === "mutation_proposed" && candidate2.project_id === decision_event.project_id && candidate2.payload_hash === terminalState.payload_hashes[0] && candidate2.sequence < decision_event.sequence);
    if (!proposalPrecedesDecision) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (proposal_event && (proposal_event.event_id !== terminalState.proposal.created_event_id || proposal_event.payload_hash !== terminalState.payload_hashes[0])) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PROPOSAL_MISMATCH:${terminal.proposal_id}`
      );
    }
    return { terminalState, terminal, decision_event, restored: false };
  });
  for (const hash2 of payload.erased_payload_hashes) state.erased_payload_hashes.add(hash2);
  for (const geneId of payload.tombstone.superseded_gene_ids) {
    const superseded = state.genotype.genes.get(geneId);
    if (superseded && superseded.status !== "erased") superseded.status = "superseded";
  }
  if (target) {
    target.status = "erased";
    target.statement = "";
    target.evidence_refs = [];
    appendUnique(target.lineage.payload_hashes, ...payload.erased_payload_hashes);
  } else {
    state.genotype.genes.set(payload.gene_id, {
      gene_id: payload.gene_id,
      semantic_key: payload.semantic_key,
      kind: payload.tombstone.prior_kind ?? "preference",
      statement: "",
      scope: payload.tombstone.prior_scope,
      expression_predicates: { task_kinds: [], operations: [] },
      regulates: [],
      authority: {
        type: "project_policy",
        actor_ref: "erasure_tombstone",
        confirmation_ref: event.event_id
      },
      status: "erased",
      lineage: {
        parent_gene_ids: [...payload.tombstone.superseded_gene_ids],
        relationships: [],
        payload_hashes: [.../* @__PURE__ */ new Set([
          ...proposalState.payload_hashes,
          ...payload.erased_payload_hashes,
          event.payload_hash
        ])]
      },
      evidence_refs: [],
      git_anchor: event.git_anchor,
      created_event_id: event.event_id
    });
  }
  for (const { terminalState, terminal, decision_event, restored } of terminalStates) {
    if (restored) continue;
    decideProposal(state, terminalState, terminal.outcome, decision_event);
  }
  decideProposal(state, proposalState, "erased", event);
  setProjectFromEvent(state, event);
}
function restoreErasedTerminal(state, terminal, decisionEvent, proposalEvent, erasure) {
  const proposal = {
    proposal_id: terminal.proposal_id,
    proposal_hash: terminal.proposal_hash,
    project_id: proposalEvent.project_id,
    expected_head: proposalEvent.previous_event_hash,
    action: terminal.action,
    semantic_key: erasure.semantic_key,
    candidate_gene: null,
    target_gene_id: terminal.action === "revoke" || terminal.action === "erase" ? erasure.gene_id : null,
    relationships: [],
    evidence_refs: [],
    git_anchor: proposalEvent.git_anchor,
    created_event_id: proposalEvent.event_id
  };
  const restored = {
    proposal,
    status: terminal.outcome,
    payload_hashes: [proposalEvent.payload_hash, decisionEvent.payload_hash],
    decision_event_id: decisionEvent.event_id
  };
  state.genotype.proposals.set(proposal.proposal_id, restored);
  state.genotype.decided_proposal_ids.add(proposal.proposal_id);
  return restored;
}
function assertTerminalTargetsErasure(proposal, erasure) {
  const proposalGeneId = proposal.action === "introduce" || proposal.action === "supersede" ? proposal.candidate_gene?.gene_id ?? null : proposal.target_gene_id;
  if (proposalGeneId !== erasure.gene_id) {
    throw new Error(`ERASURE_DECISION_TERMINAL_TARGET_MISMATCH:${proposal.proposal_id}`);
  }
  if (proposal.semantic_key !== erasure.semantic_key) {
    throw new Error(`ERASURE_DECISION_TERMINAL_SEMANTIC_KEY_MISMATCH:${proposal.proposal_id}`);
  }
}
function acceptedGene(gene, proposalState, event) {
  if (gene.lineage.payload_hashes.includes(event.payload_hash)) {
    throw new Error(`ACCEPTED_PAYLOAD_SELF_REFERENCE:${event.payload_hash}`);
  }
  const payloadHashes = [...gene.lineage.payload_hashes];
  appendUnique(payloadHashes, ...proposalState.payload_hashes, event.payload_hash);
  return {
    ...gene,
    status: "active",
    lineage: {
      parent_gene_ids: [...gene.lineage.parent_gene_ids],
      relationships: [...gene.lineage.relationships],
      payload_hashes: payloadHashes
    }
  };
}
function pendingProposal(state, payload, expectedAction) {
  const proposalId = requiredString3(payload.proposal_id, "decision proposal_id");
  const proposalHash = requiredString3(payload.proposal_hash, "decision proposal_hash");
  const proposalState = state.genotype.proposals.get(proposalId);
  if (!proposalState) throw new Error(`PROPOSAL_NOT_FOUND:${proposalId}`);
  if (proposalState.status !== "proposed" || state.genotype.decided_proposal_ids.has(proposalId)) {
    throw new Error(`PROPOSAL_ALREADY_DECIDED:${proposalId}:${proposalState.status}`);
  }
  if (proposalState.proposal.proposal_hash !== proposalHash) {
    throw new Error(`PROPOSAL_HASH_MISMATCH:${proposalId}`);
  }
  if (expectedAction && proposalState.proposal.action !== expectedAction) {
    throw new Error(`PROPOSAL_ACTION_MISMATCH:${proposalId}:${expectedAction}`);
  }
  return proposalState;
}
function decideProposal(state, proposalState, status, event) {
  proposalState.status = status;
  proposalState.decision_event_id = event.event_id;
  state.genotype.decided_proposal_ids.add(proposalState.proposal.proposal_id);
}
function assertCandidateMatches(proposal, gene) {
  if (!proposal.candidate_gene) {
    throw new Error(`PROPOSAL_CANDIDATE_MISSING:${proposal.proposal_id}`);
  }
  const decisionCandidate = {
    gene_id: gene.gene_id,
    semantic_key: gene.semantic_key,
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates,
    relationships: gene.lineage.relationships,
    evidence_refs: gene.evidence_refs,
    git_anchor: gene.git_anchor
  };
  if (proposal.semantic_key !== proposal.candidate_gene.semantic_key || canonicalJson(proposal.candidate_gene) !== canonicalJson(decisionCandidate)) {
    throw new Error(`PROPOSAL_CANDIDATE_MISMATCH:${proposal.proposal_id}`);
  }
}
function parseErasurePayload(value) {
  const payload = asRecord(value, "erasure payload");
  const hashes = validateErasedPayloadHashes(payload);
  const tombstone = payload.tombstone === void 0 ? {} : asRecord(payload.tombstone, "erasure tombstone");
  const priorKind = tombstone.prior_kind === void 0 ? null : parseGeneKind(tombstone.prior_kind);
  return {
    proposal_id: requiredString3(payload.proposal_id, "erasure proposal_id"),
    proposal_hash: requiredString3(payload.proposal_hash, "erasure proposal_hash"),
    gene_id: requiredString3(payload.gene_id, "erasure gene_id"),
    semantic_key: requiredString3(payload.semantic_key, "erasure semantic_key"),
    erased_payload_hashes: hashes,
    tombstone: {
      prior_kind: priorKind,
      prior_scope: parsePriorScope(tombstone.prior_scope),
      superseded_gene_ids: optionalStringArray(
        tombstone.superseded_gene_ids,
        "erasure superseded_gene_ids"
      ) ?? [],
      decision_terminals: parseDecisionTerminals2(tombstone.decision_terminals)
    }
  };
}
function parseDecisionTerminals2(value) {
  if (value === void 0) return [];
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:decision_terminals must contain 0-${MAX_ARRAY_ITEMS} entries`
    );
  }
  const proposalIds = /* @__PURE__ */ new Set();
  const decisionEventIds = /* @__PURE__ */ new Set();
  return value.map((item) => {
    const terminal = asRecord(item, "erasure decision terminal");
    assertOnlyKeys(terminal, [
      "proposal_id",
      "proposal_hash",
      "action",
      "outcome",
      "decision_event_id",
      "decision_payload_hash",
      "proposal_event_id",
      "proposal_payload_hash",
      "gene_id"
    ], "erasure decision terminal");
    const action = requiredString3(terminal.action, "erasure decision terminal action");
    if (!PROPOSAL_ACTIONS.has(action)) {
      throw new Error(`Invalid erasure decision terminal action: ${action}`);
    }
    const outcome = requiredString3(terminal.outcome, "erasure decision terminal outcome");
    if (!DECISION_OUTCOMES.has(outcome)) {
      throw new Error(`Invalid erasure decision terminal outcome: ${outcome}`);
    }
    const parsed = {
      proposal_id: requiredString3(
        terminal.proposal_id,
        "erasure decision terminal proposal_id"
      ),
      proposal_hash: requiredString3(
        terminal.proposal_hash,
        "erasure decision terminal proposal_hash"
      ),
      action,
      outcome,
      decision_event_id: requiredString3(
        terminal.decision_event_id,
        "erasure decision terminal decision_event_id"
      ),
      decision_payload_hash: requiredString3(
        terminal.decision_payload_hash,
        "erasure decision terminal decision_payload_hash"
      ),
      proposal_event_id: optionalString(
        terminal.proposal_event_id,
        "erasure decision terminal proposal_event_id"
      ),
      proposal_payload_hash: optionalString(
        terminal.proposal_payload_hash,
        "erasure decision terminal proposal_payload_hash"
      ),
      gene_id: optionalString(
        terminal.gene_id,
        "erasure decision terminal gene_id"
      )
    };
    if (parsed.proposal_event_id === null !== (parsed.proposal_payload_hash === null)) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PROPOSAL_BINDING_INCOMPLETE:${parsed.proposal_id}`
      );
    }
    if (proposalIds.has(parsed.proposal_id)) {
      throw new Error(
        `ERASURE_TOMBSTONE_INVALID:duplicate decision terminal proposal ${parsed.proposal_id}`
      );
    }
    if (decisionEventIds.has(parsed.decision_event_id)) {
      throw new Error(
        `ERASURE_TOMBSTONE_INVALID:duplicate decision terminal event ${parsed.decision_event_id}`
      );
    }
    proposalIds.add(parsed.proposal_id);
    decisionEventIds.add(parsed.decision_event_id);
    return parsed;
  });
}
async function bindErasureProposal(events, erasureEvent, payload, erasedPayloadHashes, loadPayload) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.event_type !== "mutation_proposed" || event.project_id !== erasureEvent.project_id || event.sequence >= erasureEvent.sequence || erasedPayloadHashes.has(event.payload_hash)) {
      continue;
    }
    const value = asRecord(await loadPayload(event.payload_hash), "proposal payload");
    const proposal = parseMutationProposal(value.proposal ?? value);
    if (proposal.proposal_id !== payload.proposal_id) continue;
    if (proposal.proposal_hash !== payload.proposal_hash) {
      throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
    }
    return { event, proposal };
  }
  throw new Error(`PROPOSAL_NOT_FOUND:${payload.proposal_id}`);
}
function bindDecisionTerminals(events, erasureEvent, payload) {
  const erasedHashes = new Set(payload.erased_payload_hashes);
  const bound = payload.tombstone.decision_terminals.map((terminal) => {
    const decisionEvent = events.find((event) => event.event_id === terminal.decision_event_id);
    if (!decisionEvent || decisionEvent.project_id !== erasureEvent.project_id || decisionEvent.sequence >= erasureEvent.sequence) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (decisionEvent.payload_hash !== terminal.decision_payload_hash || !erasedHashes.has(terminal.decision_payload_hash)) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PAYLOAD_MISMATCH:${terminal.decision_event_id}`
      );
    }
    const eventOutcome = decisionOutcome(decisionEvent.event_type);
    if (eventOutcome !== terminal.outcome) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_OUTCOME_MISMATCH:${terminal.decision_event_id}`
      );
    }
    const requiredAction3 = outcomeAction(terminal.outcome);
    if (requiredAction3 !== null && terminal.action !== requiredAction3) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_ACTION_MISMATCH:${terminal.proposal_id}`
      );
    }
    const decisionBinding = decisionEvent.decision_binding;
    if (!decisionBinding || decisionBinding.proposal_id !== terminal.proposal_id || decisionBinding.proposal_hash !== terminal.proposal_hash || decisionBinding.action !== terminal.action || decisionBinding.outcome !== terminal.outcome || decisionBinding.decision_event_id !== terminal.decision_event_id) {
      throw new Error(
        `ERASURE_DECISION_BINDING_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (decisionBinding.gene_id !== payload.gene_id || decisionBinding.semantic_key !== payload.semantic_key || terminal.gene_id !== null && terminal.gene_id !== decisionBinding.gene_id) {
      throw new Error(
        `ERASURE_DECISION_BINDING_TARGET_MISMATCH:${terminal.decision_event_id}`
      );
    }
    let proposalEvent = null;
    if (terminal.proposal_event_id !== null && terminal.proposal_payload_hash !== null) {
      proposalEvent = events.find(
        (event) => event.event_id === terminal.proposal_event_id
      ) ?? null;
      if (!proposalEvent || proposalEvent.event_type !== "mutation_proposed" || proposalEvent.project_id !== erasureEvent.project_id || proposalEvent.sequence >= decisionEvent.sequence || proposalEvent.payload_hash !== terminal.proposal_payload_hash || !erasedHashes.has(terminal.proposal_payload_hash)) {
        throw new Error(
          `ERASURE_DECISION_TERMINAL_PROPOSAL_MISMATCH:${terminal.proposal_id}`
        );
      }
    }
    return { terminal, decision_event: decisionEvent, proposal_event: proposalEvent };
  });
  const boundEventIds = new Set(bound.map(({ decision_event }) => decision_event.event_id));
  for (const event of events) {
    if (erasedHashes.has(event.payload_hash) && decisionOutcome(event.event_type) !== null && !boundEventIds.has(event.event_id)) {
      throw new Error(`ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${event.event_id}`);
    }
  }
  return bound;
}
function decisionOutcome(eventType) {
  switch (eventType) {
    case "mutation_accepted":
      return "accepted";
    case "mutation_rejected":
      return "rejected";
    case "mutation_superseded":
      return "superseded";
    case "mutation_revoked":
      return "revoked";
    default:
      return null;
  }
}
function outcomeAction(outcome) {
  switch (outcome) {
    case "accepted":
      return "introduce";
    case "superseded":
      return "supersede";
    case "revoked":
      return "revoke";
    case "rejected":
      return null;
  }
}
function parsePriorScope(value) {
  if (value === void 0) return { paths: [], modules: [] };
  if (Array.isArray(value)) return { paths: stringArray2(value, "prior_scope"), modules: [] };
  return parseGeneScope(value);
}
function parseMutationProposal(value) {
  const proposal = asRecord(value, "mutation proposal");
  const action = requiredString3(proposal.action, "proposal action");
  if (!PROPOSAL_ACTIONS.has(action)) {
    throw new Error(`Invalid proposal action: ${action}`);
  }
  return {
    proposal_id: requiredString3(proposal.proposal_id, "proposal_id"),
    proposal_hash: requiredString3(proposal.proposal_hash, "proposal_hash"),
    project_id: requiredString3(proposal.project_id, "proposal project_id"),
    expected_head: nullableString2(proposal.expected_head, "proposal expected_head"),
    action,
    semantic_key: requiredString3(proposal.semantic_key, "proposal semantic_key"),
    candidate_gene: proposal.candidate_gene === null ? null : parseGeneDraft(proposal.candidate_gene),
    target_gene_id: nullableString2(proposal.target_gene_id, "proposal target_gene_id"),
    relationships: parseRelationships(proposal.relationships),
    evidence_refs: stringArray2(proposal.evidence_refs, "proposal evidence_refs"),
    git_anchor: nullableString2(proposal.git_anchor, "proposal git_anchor"),
    ...proposal.authority === void 0 ? {} : { authority: parseAuthority(proposal.authority, "proposal authority") },
    created_event_id: requiredString3(proposal.created_event_id, "proposal created_event_id")
  };
}
function parseProjectGene(value) {
  const gene = asRecord(value, "project gene");
  const lineage = asRecord(gene.lineage, "gene lineage");
  const draft = parseGeneDraft(gene, lineage.relationships);
  const status = requiredString3(gene.status, "gene status");
  if (!GENE_STATUSES.has(status)) {
    throw new Error(`Invalid gene status: ${status}`);
  }
  return {
    ...draft,
    authority: parseAuthority(gene.authority, "gene authority"),
    status,
    lineage: {
      parent_gene_ids: stringArray2(lineage.parent_gene_ids, "gene parent_gene_ids"),
      relationships: parseRelationships(lineage.relationships),
      payload_hashes: stringArray2(lineage.payload_hashes, "gene payload_hashes")
    },
    created_event_id: requiredString3(gene.created_event_id, "gene created_event_id")
  };
}
function parseAuthority(value, label) {
  const authority2 = asRecord(value, label);
  assertOnlyKeys(authority2, [
    "actor_ref",
    "confirmation_ref",
    "type"
  ], label);
  const authorityType = requiredString3(authority2.type, `${label} type`);
  if (authorityType !== "explicit_user" && authorityType !== "project_policy") {
    throw new Error(`Invalid ${label} type: ${authorityType}`);
  }
  return {
    type: authorityType,
    actor_ref: requiredString3(authority2.actor_ref, `${label} actor_ref`),
    confirmation_ref: requiredString3(authority2.confirmation_ref, `${label} confirmation_ref`)
  };
}
function parseGeneDraft(value, relationshipValue) {
  const gene = asRecord(value, "gene draft");
  return {
    gene_id: requiredString3(gene.gene_id, "gene_id"),
    semantic_key: requiredString3(gene.semantic_key, "gene semantic_key"),
    kind: parseGeneKind(gene.kind),
    statement: requiredString3(gene.statement, "gene statement"),
    scope: parseGeneScope(gene.scope),
    expression_predicates: parseExpressionPredicates(gene.expression_predicates),
    regulates: stringArray2(gene.regulates, "gene regulates"),
    relationships: parseRelationships(relationshipValue ?? gene.relationships),
    evidence_refs: stringArray2(gene.evidence_refs, "gene evidence_refs"),
    git_anchor: nullableString2(gene.git_anchor, "gene git_anchor")
  };
}
function parseMutationCandidate(value) {
  const candidate2 = asRecord(value, "mutation candidate");
  const source = requiredString3(candidate2.source, "candidate source");
  if (source !== "observation" && source !== "legacy_import" && source !== "explicit_user") {
    throw new Error(`Invalid mutation candidate source: ${source}`);
  }
  return { ...parseGeneDraft(candidate2), source };
}
function parseObservation(value) {
  const item = asRecord(value, "observation");
  return {
    observation_id: requiredString3(item.observation_id, "observation_id"),
    fact_type: requiredString3(item.fact_type, "observation fact_type"),
    summary: requiredString3(item.summary, "observation summary"),
    paths: stringArray2(item.paths, "observation paths"),
    evidence_refs: parseArray2(item.evidence_refs, "observation evidence_refs", parseEvidenceRef),
    git_anchor: nullableString2(item.git_anchor, "observation git_anchor"),
    created_event_id: requiredString3(item.created_event_id, "observation created_event_id")
  };
}
function parseEvidenceRef(value) {
  const evidence = asRecord(value, "evidence reference");
  const kind = requiredString3(evidence.kind, "evidence kind");
  if (!["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"].includes(kind)) {
    throw new Error(`Invalid evidence kind: ${kind}`);
  }
  return {
    evidence_id: requiredString3(evidence.evidence_id, "evidence_id"),
    kind,
    summary: requiredString3(evidence.summary, "evidence summary"),
    paths: stringArray2(evidence.paths, "evidence paths"),
    sha256: nullableString2(evidence.sha256, "evidence sha256"),
    git_anchor: nullableString2(evidence.git_anchor, "evidence git_anchor")
  };
}
function parseGeneKind(value) {
  const kind = requiredString3(value, "gene kind");
  if (!GENE_KINDS.has(kind)) throw new Error(`Invalid gene kind: ${kind}`);
  return kind;
}
function parseGeneScope(value) {
  const scope = asRecord(value, "gene scope");
  return {
    paths: stringArray2(scope.paths, "gene scope paths"),
    modules: stringArray2(scope.modules, "gene scope modules")
  };
}
function parseExpressionPredicates(value) {
  const predicates = asRecord(value, "expression predicates");
  return {
    task_kinds: stringArray2(predicates.task_kinds, "predicate task_kinds"),
    operations: stringArray2(predicates.operations, "predicate operations")
  };
}
function parseRelationships(value) {
  return parseArray2(value, "gene relationships", (item) => {
    const relationship = asRecord(item, "gene relationship");
    const type = requiredString3(relationship.type, "relationship type");
    if (!RELATIONSHIP_TYPES.has(type)) throw new Error(`Invalid relationship type: ${type}`);
    return {
      gene_id: requiredString3(relationship.gene_id, "relationship gene_id"),
      type
    };
  });
}
function parseArray2(value, label, parse3) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value.map(parse3);
}
function stringArray2(value, label) {
  return parseArray2(value, label, (item) => requiredString3(item, label));
}
function optionalStringArray(value, label) {
  return value === void 0 ? null : stringArray2(value, label);
}
function requiredString3(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${label} must be a nonempty string`);
  }
  return value;
}
function optionalString(value, label) {
  return value === void 0 ? null : requiredString3(value, label);
}
function nullableString2(value, label) {
  return value === null ? null : requiredString3(value, label);
}
function asRecord(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value;
}
function assertOnlyKeys(value, allowed, label) {
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) throw new Error(`${label} contains unsupported field: ${key}`);
  }
}
function appendUnique(values, ...items) {
  const present = new Set(values);
  for (const item of items) {
    if (present.has(item)) continue;
    present.add(item);
    values.push(item);
  }
}
function setProjectFromEvent(state, event) {
  assertProjectFromEvent(state, event);
  state.project_id = event.project_id;
}
function assertProjectFromEvent(state, event) {
  if (state.project_id !== null && state.project_id !== event.project_id) {
    throw new Error(`PROJECT_ID_CHANGED:${state.project_id}:${event.project_id}`);
  }
}
function invalidPayload(event, error2) {
  return new KernelReductionError(
    "KERNEL_REDUCTION_INVALID",
    event,
    error2 instanceof Error ? error2.message : String(error2),
    { cause: error2 }
  );
}

// src/kernel/sensitiveData.ts
var SPECIFIC_SECRET_PATTERNS = [
  ["private_key", /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/],
  ["openai_api_key", /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/],
  ["github_token", /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["slack_token", /\b(?:xox[baprs]|xapp)-[A-Za-z0-9-]{10,}\b/],
  ["google_api_key", /\bAIza[A-Za-z0-9_-]{20,}\b/],
  ["database_url", /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^\s:/]+:[^\s/@]+@/i]
];
var BEARER_TOKEN_PATTERN = /\bbearer\s+[A-Za-z0-9._~+/-]+={0,2}(?=$|[^A-Za-z0-9._~+/=-])/i;
var CREDENTIAL_ASSIGNMENT_PATTERN = /(?:^|[^\w])["']?(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?key|auth[_-]?token|token|access[_-]?token|refresh[_-]?token|client[_-]?secret)\b["']?\s*[:=]\s*(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s"',;}\]]+)/i;
var CREDENTIAL_FIELD_NAMES = /* @__PURE__ */ new Set([
  "password",
  "passwd",
  "pwd",
  "secret",
  "apikey",
  "accesskey",
  "authtoken",
  "token",
  "accesstoken",
  "refreshtoken",
  "clientsecret"
]);
function detectSensitiveData(value) {
  const matches = [];
  const active = /* @__PURE__ */ new WeakSet();
  const addMatch = (kind, fieldPath) => {
    if (!matches.some((match) => match.kind === kind && match.field_path === fieldPath)) {
      matches.push({ kind, field_path: fieldPath });
    }
  };
  visitStrings(
    value,
    "$",
    active,
    (text, fieldPath) => classifySensitiveData(text).forEach((kind) => addMatch(kind, fieldPath)),
    (fieldPath) => addMatch("credential_assignment", fieldPath)
  );
  return matches;
}
function assertPayloadBounds(value, limits) {
  assertPositiveInteger(limits.max_bytes, "max_bytes");
  const maxItems = limits.max_items ?? MAX_ARRAY_ITEMS;
  const maxDepth = limits.max_depth ?? MAX_ARRAY_ITEMS;
  assertPositiveInteger(maxItems, "max_items");
  assertPositiveInteger(maxDepth, "max_depth");
  const active = /* @__PURE__ */ new WeakSet();
  validateShape(value, limits.label, 0, maxDepth, maxItems, active);
  const bytes = Buffer.byteLength(typeof value === "string" ? value : canonicalJson(value), "utf8");
  if (bytes > limits.max_bytes) {
    throw new Error(`${limits.label} exceeds ${limits.max_bytes} bytes.`);
  }
}
function classifySensitiveData(text) {
  const specificKinds = SPECIFIC_SECRET_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);
  if (specificKinds.length > 0) return specificKinds;
  if (BEARER_TOKEN_PATTERN.test(text)) return ["bearer_token"];
  if (CREDENTIAL_ASSIGNMENT_PATTERN.test(text)) return ["credential_assignment"];
  return [];
}
function visitStrings(value, fieldPath, active, visit, visitStructuredCredential) {
  if (typeof value === "string") {
    visit(value, fieldPath);
    return;
  }
  if (value === null || typeof value !== "object" || active.has(value)) return;
  active.add(value);
  try {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visitStrings(
        item,
        `${fieldPath}[${index}]`,
        active,
        visit,
        visitStructuredCredential
      ));
      return;
    }
    const entries = Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
    for (const [index, [key, item]] of entries.entries()) {
      const keyPath = `${fieldPath}[${index}]`;
      visit(key, keyPath);
      if (isStructuredCredential(key, item)) visitStructuredCredential(keyPath);
      visitStrings(item, keyPath, active, visit, visitStructuredCredential);
    }
  } finally {
    active.delete(value);
  }
}
function isStructuredCredential(key, value) {
  if (typeof value !== "string" || value.length === 0) return false;
  const normalizedKey = key.replace(/[_-]/g, "").toLowerCase();
  return CREDENTIAL_FIELD_NAMES.has(normalizedKey) && classifySensitiveData(value).length === 0;
}
function validateShape(value, label, depth, maxDepth, maxItems, active) {
  if (value === null || typeof value !== "object") return;
  if (depth >= maxDepth) throw new Error(`${label} exceeds maximum depth ${maxDepth}.`);
  if (active.has(value)) throw new Error(`${label} contains a circular reference.`);
  active.add(value);
  try {
    if (Array.isArray(value)) {
      if (value.length > maxItems) throw new Error(`${label} exceeds ${maxItems} array items.`);
      value.forEach((item) => validateShape(item, label, depth + 1, maxDepth, maxItems, active));
      return;
    }
    for (const item of Object.values(value)) {
      validateShape(item, label, depth + 1, maxDepth, maxItems, active);
    }
  } finally {
    active.delete(value);
  }
}
function assertPositiveInteger(value, label) {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${label} must be a positive integer.`);
}

// src/kernel/ledger.ts
var HEAD_FILENAME = "head.json";
var HASH_PATTERN5 = /^[0-9a-f]{64}$/;
var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var SEGMENT_PATTERN3 = /^events-([0-9]{6,})\.jsonl$/;
var MAX_DECISION_BINDING_STRING_BYTES = 256;
var PROPOSAL_ACTIONS2 = /* @__PURE__ */ new Set([
  "introduce",
  "supersede",
  "revoke",
  "erase"
]);
var DECISION_OUTCOMES2 = /* @__PURE__ */ new Set([
  "accepted",
  "rejected",
  "superseded",
  "revoked"
]);
var LEDGER_EVENT_KEYS = [
  "event_hash",
  "event_id",
  "event_type",
  "git_anchor",
  "payload_hash",
  "previous_event_hash",
  "project_id",
  "recorded_at",
  "schema_version",
  "sequence"
];
var WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES5 = /* @__PURE__ */ new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
var STORAGE_DIRECTORIES = [
  "ledger",
  "checkpoints",
  "indexes",
  "payloads",
  "quarantine",
  "backups"
];
var LedgerDataError = class extends Error {
  constructor(code, message, sequence, segment) {
    super(message);
    this.code = code;
    this.sequence = sequence;
    this.segment = segment;
  }
  code;
  sequence;
  segment;
};
function assertCommittedEventIntegrity(event, previousHash, projectId, segment) {
  if (event.previous_event_hash !== previousHash) {
    throw new LedgerDataError(
      "EVENT_PREVIOUS_HASH_MISMATCH",
      `Ledger sequence ${event.sequence} has an invalid previous hash.`,
      event.sequence,
      segment
    );
  }
  if (event.project_id !== projectId) {
    throw new LedgerDataError(
      "EVENT_PROJECT_MISMATCH",
      `Ledger sequence ${event.sequence} belongs to another project.`,
      event.sequence,
      segment
    );
  }
  if (event.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new LedgerDataError(
      "EVENT_SCHEMA_MISMATCH",
      `Ledger sequence ${event.sequence} has an unsupported schema.`,
      event.sequence,
      segment
    );
  }
  const { event_hash: eventHash, ...eventWithoutHash } = event;
  if (sha256Canonical(eventWithoutHash) !== eventHash) {
    throw new LedgerDataError(
      "EVENT_HASH_MISMATCH",
      `Ledger sequence ${event.sequence} has an invalid canonical hash.`,
      event.sequence,
      segment
    );
  }
}
var LedgerWriteError = class extends Error {
  constructor(code, message, current_head, committed, options) {
    super(message, options);
    this.code = code;
    this.current_head = current_head;
    this.committed = committed;
  }
  code;
  current_head;
  committed;
};
var LedgerStore = class {
  project_storage_root;
  project_id;
  paths;
  lock;
  file_operations;
  index_file_operations;
  failpoint;
  constructor(options) {
    if (typeof options.project_id !== "string" || !UUID_PATTERN.test(options.project_id)) {
      throw new Error("Ledger project_id must be an RFC-style UUID.");
    }
    this.project_storage_root = resolve6(options.project_storage_root);
    this.project_id = options.project_id;
    this.paths = createLedgerPaths(this.project_storage_root);
    this.lock = new ProjectLock(this.project_storage_root);
    this.failpoint = options.failpoint;
    this.index_file_operations = options.index_file_operations ?? {};
    this.file_operations = {
      open: options.file_operations?.open ?? (async (path, flags) => open5(path, flags)),
      link: options.file_operations?.link ?? (async (existingPath, newPath) => link(existingPath, newPath)),
      rename: options.file_operations?.rename ?? (async (source, target) => rename6(source, target)),
      rm: options.file_operations?.rm ?? (async (path, rmOptions) => rm6(path, rmOptions)),
      sync_directory: options.file_operations?.sync_directory ?? syncDirectory3
    };
  }
  async readHead() {
    let raw;
    try {
      raw = await readFile6(this.paths.head, "utf8");
    } catch (error2) {
      if (isNodeError6(error2, "ENOENT")) return null;
      throw new Error(`Failed to read ledger head ${this.paths.head}: ${messageFrom4(error2)}`, {
        cause: error2
      });
    }
    let value;
    try {
      value = JSON.parse(raw);
      return validateHead(value);
    } catch (error2) {
      throw new Error(`Invalid ledger head ${this.paths.head}: ${messageFrom4(error2)}`, {
        cause: error2
      });
    }
  }
  async readCommittedEvents() {
    const head = await this.readHead();
    if (!head) return [];
    return (await this.scanCommittedSegments(head)).committed.map(({ event }) => event);
  }
  async readPayload(hash2) {
    if (!HASH_PATTERN5.test(hash2)) throw new Error(`Invalid payload hash: ${hash2}.`);
    const target = resolveContainedPath2(this.paths.root, "payloads", `${hash2}.json`);
    let raw;
    try {
      raw = await readFile6(target, "utf8");
    } catch (error2) {
      if (isNodeError6(error2, "ENOENT")) throw new Error(`PAYLOAD_NOT_FOUND:${hash2}`);
      throw new Error(`Failed to read payload ${hash2}: ${messageFrom4(error2)}`, { cause: error2 });
    }
    let value;
    try {
      value = JSON.parse(raw);
    } catch (error2) {
      throw new Error(`PAYLOAD_INVALID:${hash2}:malformed JSON`, { cause: error2 });
    }
    const envelope = validatePayloadEnvelope(value, hash2);
    assertPayloadBounds(envelope, {
      label: "event payload",
      max_bytes: MAX_EVENT_PAYLOAD_BYTES
    });
    const canonicalBytes = `${canonicalJson(envelope)}
`;
    if (raw !== canonicalBytes) throw new Error(`PAYLOAD_NON_CANONICAL:${hash2}`);
    if (sha256Canonical(envelope) !== hash2) throw new Error(`PAYLOAD_HASH_MISMATCH:${hash2}`);
    return envelope;
  }
  async append(input) {
    validateAppendInput(input);
    const preflightHead = await this.readHead();
    if ((preflightHead?.event_hash ?? null) !== input.expected_head) {
      throw staleLedgerHead(preflightHead);
    }
    return this.lock.withLock(async () => {
      const preRecoveryHead = await this.readHead();
      if ((preRecoveryHead?.event_hash ?? null) !== input.expected_head) {
        throw staleLedgerHead(preRecoveryHead);
      }
      const { recovery, write_head: writeHead } = await this.completeRecoveryUnderLock();
      try {
        return await this.appendUnderLock(input, writeHead);
      } catch (error2) {
        if (!recovery.recovered) throw error2;
        const visibleHead = await this.readHead();
        if ((visibleHead?.event_hash ?? null) !== (writeHead?.event_hash ?? null)) {
          throw error2;
        }
        throw new LedgerWriteError(
          "LEDGER_RETRY_REQUIRED",
          `LEDGER_RETRY_REQUIRED:current_head=${headLabel(visibleHead)}:${messageFrom4(error2)}`,
          visibleHead,
          false,
          { cause: error2 }
        );
      }
    });
  }
  async removeCommittedPayloads(hashes) {
    const requested = validatePayloadHashes(hashes);
    return this.lock.withLock(async () => {
      await this.completeRecoveryUnderLock();
      const snapshot2 = await this.inspectCommittedSnapshot();
      if (!snapshot2.verification.valid) {
        const code = snapshot2.verification.error?.code ?? "UNKNOWN";
        const detail = snapshot2.verification.error?.message ?? "committed ledger verification failed";
        throw new Error(`COMMITTED_CHAIN_INVALID:${code}:${detail}`);
      }
      const committed = await collectCommittedErasureState(this, snapshot2.events);
      const authorized = new Set(committed.erased_payload_hashes);
      for (const hash2 of requested) {
        if (!authorized.has(hash2)) {
          throw new Error(`ERASURE_NOT_COMMITTED:${hash2}`);
        }
      }
      return this.removePayloadHashes(requested);
    });
  }
  async recover() {
    return this.lock.withLock(async () => (await this.completeRecoveryUnderLock()).recovery);
  }
  async completeRecoveryUnderLock() {
    const recovery = await recoverLedgerForWrite(this);
    let writeHead = recovery.restored_head;
    if (!recovery.recovered) return { recovery, write_head: writeHead };
    await this.runRecoveryFailpoint("before_recovery_event");
    const recoveryWrite = await this.appendUnderLock(
      recoveryEventInput(recovery),
      writeHead,
      {
        recovery: true,
        before_head_commit: async (event) => {
          await armPendingRecoveryEvent(this.project_storage_root, event.event_hash);
        }
      }
    );
    writeHead = recoveryWrite.head;
    await completePendingRecovery(this.project_storage_root, recoveryWrite.event.event_hash);
    return { recovery, write_head: writeHead };
  }
  async appendUnderLock(input, current, options = {}) {
    const eventId = randomUUID6();
    const payloadValue = typeof input.payload === "function" ? input.payload(eventId) : input.payload;
    const decisionBinding = await this.resolveDecisionBinding(
      input.event_type,
      payloadValue,
      eventId
    );
    const erasureHashes = input.event_type === "mutation_erased" ? await this.authorizeErasureAppend(payloadValue, (current?.sequence ?? 0) + 1) : [];
    const payloadEnvelope = {
      payload_id: randomUUID6(),
      schema_version: KERNEL_SCHEMA_VERSION,
      value: payloadValue
    };
    assertPayloadBounds(payloadEnvelope, {
      label: "event payload",
      max_bytes: MAX_EVENT_PAYLOAD_BYTES
    });
    const payloadHash = sha256Canonical(payloadEnvelope);
    if (erasureHashes.includes(payloadHash)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payload cannot erase itself");
    }
    await this.createLayout();
    await this.writePayload(payloadHash, payloadEnvelope);
    await this.runFailpoint("after_payload_sync");
    if (options.recovery) await this.runRecoveryFailpoint("after_recovery_payload_sync");
    const sequence = (current?.sequence ?? 0) + 1;
    const eventWithoutHash = {
      event_id: eventId,
      sequence,
      event_type: input.event_type,
      project_id: this.project_id,
      previous_event_hash: current?.event_hash ?? null,
      payload_hash: payloadHash,
      ...decisionBinding === void 0 ? {} : { decision_binding: decisionBinding },
      git_anchor: input.git_anchor,
      recorded_at: (/* @__PURE__ */ new Date()).toISOString(),
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const event = {
      ...eventWithoutHash,
      event_hash: sha256Canonical(eventWithoutHash)
    };
    const segment = ledgerSegmentNameForSequence(sequence);
    await this.appendEvent(segment, event);
    await this.runFailpoint("after_event_sync");
    if (options.recovery) await this.runRecoveryFailpoint("after_recovery_event_sync");
    await options.before_head_commit?.(event);
    if (options.recovery) await this.runRecoveryFailpoint("before_recovery_head_commit");
    const head = {
      sequence,
      event_id: eventId,
      event_hash: event.event_hash,
      segment
    };
    let postCommitDegraded = await this.commitHead(head);
    try {
      await this.runFailpoint("after_head_commit");
      if (options.recovery) await this.runRecoveryFailpoint("after_recovery_head_commit");
    } catch (error2) {
      throw committedFailpointError(
        options.recovery ? "after_recovery_head_commit" : "after_head_commit",
        head,
        error2
      );
    }
    if (erasureHashes.length > 0) {
      try {
        await this.runFailpoint("after_erasure_commit");
      } catch (error2) {
        throw committedFailpointError("after_erasure_commit", head, error2);
      }
      try {
        await this.removePayloadHashes(erasureHashes);
      } catch {
        postCommitDegraded = true;
      }
    }
    try {
      await this.rebuildIndexes(head);
    } catch {
      postCommitDegraded = true;
    }
    try {
      await input.after_commit?.(head);
    } catch {
      postCommitDegraded = true;
    }
    return {
      event,
      head,
      payload_hash: payloadHash,
      post_commit_degraded: postCommitDegraded
    };
  }
  async resolveDecisionBinding(eventType, payload, eventId) {
    const outcome = decisionOutcomeForEventType(eventType);
    if (outcome === null) return void 0;
    const identity = decisionProposalIdentity(payload);
    const events = await this.readCommittedEvents();
    const erasedPayloadHashes = new Set(
      (await collectCommittedErasureState(this, events)).erased_payload_hashes
    );
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index];
      if (event.event_type !== "mutation_proposed") continue;
      if (erasedPayloadHashes.has(event.payload_hash)) continue;
      const proposal = mutationProposalRecord((await this.readPayload(event.payload_hash)).value);
      if (proposal.proposal_id !== identity.proposal_id || proposal.proposal_hash !== identity.proposal_hash) {
        continue;
      }
      const action = requiredProposalAction(proposal.action);
      const target = decisionProposalTarget(proposal, action);
      const requiredAction3 = outcomeAction2(outcome);
      if (requiredAction3 !== null && action !== requiredAction3) {
        throw new Error(
          `DECISION_BINDING_ACTION_MISMATCH:${identity.proposal_id}:${eventType}`
        );
      }
      return {
        ...identity,
        action,
        outcome,
        decision_event_id: eventId,
        gene_id: target.gene_id,
        semantic_key: target.semantic_key
      };
    }
    throw new Error(`DECISION_BINDING_PROPOSAL_NOT_FOUND:${identity.proposal_id}`);
  }
  async authorizeErasureAppend(payload, erasureSequence) {
    const events = await this.readCommittedEvents();
    let state;
    try {
      state = await reduceKernelState(events, async (hash2) => (await this.readPayload(hash2)).value);
    } catch (error2) {
      throw new Error("ERASURE_AUTHORIZATION_PRESTATE_INVALID", { cause: error2 });
    }
    const authorized = await authorizeErasurePayload({
      project_id: this.project_id,
      erasure_sequence: erasureSequence,
      events,
      payload,
      load_payload: async (hash2) => (await this.readPayload(hash2)).value
    });
    const target = state.genotype.genes.get(authorized.gene_id);
    if (!target || target.semantic_key !== authorized.semantic_key || target.status === "erased") {
      throw new Error("ERASURE_AUTHORIZATION_TARGET_STATE_INVALID");
    }
    const proposal = state.genotype.proposals.get(authorized.proposal_id);
    if (!proposal || proposal.status !== "proposed" || proposal.proposal.proposal_hash !== authorized.proposal_hash || proposal.proposal.action !== "erase" || proposal.proposal.target_gene_id !== authorized.gene_id || proposal.proposal.semantic_key !== authorized.semantic_key) {
      throw new Error("ERASURE_AUTHORIZATION_PROPOSAL_STATE_INVALID");
    }
    return authorized.erased_payload_hashes;
  }
  async rebuildIndexes(head) {
    const events = await this.readCommittedEvents();
    const state = await reduceKernelState(events, async (hash2) => (await this.readPayload(hash2)).value);
    await writeIndexesAtomically(
      { project_storage_root: this.project_storage_root },
      state,
      head,
      this.index_file_operations
    );
  }
  async runFailpoint(name) {
    await this.failpoint?.(name);
  }
  async runRecoveryFailpoint(name) {
    await this.runFailpoint(name);
  }
  async verifyCommittedChain() {
    return (await this.inspectCommittedSnapshot()).verification;
  }
  async readVerifiedCommittedSnapshot() {
    const snapshot2 = await this.inspectCommittedSnapshot();
    if (!snapshot2.verification.valid) {
      const code = snapshot2.verification.error?.code ?? "UNKNOWN";
      const detail = snapshot2.verification.error?.message ?? "committed ledger verification failed";
      throw new Error(`RECOVERY_COMMITTED_CHAIN_INVALID:${code}:${detail}`);
    }
    return {
      head: snapshot2.verification.head,
      events: snapshot2.events
    };
  }
  async inspectCommittedSnapshot() {
    let head;
    try {
      head = await this.readHead();
    } catch (error2) {
      return {
        verification: invalidVerification(null, 0, "unknown", "HEAD_INVALID", messageFrom4(error2)),
        events: []
      };
    }
    if (!head) {
      const tailState2 = await this.inspectHeadlessTail();
      return {
        verification: {
          valid: true,
          head: null,
          committed_event_count: 0,
          tail_state: tailState2,
          error: null
        },
        events: []
      };
    }
    let committedEventCount = 0;
    let previousHash = null;
    let finalEvent;
    let headRecord;
    const committedEvents = [];
    try {
      const headSegmentNumber = requiredHeadSegmentNumber(head);
      for (let segmentNumber2 = 1; segmentNumber2 <= headSegmentNumber; segmentNumber2 += 1) {
        const segment = segmentNameForNumber(segmentNumber2);
        const firstSequence = committedEventCount + 1;
        const records = await this.readRequiredSegmentRecords(segment, firstSequence);
        const requiredRecordCount = segmentNumber2 === headSegmentNumber ? head.sequence - committedEventCount : LEDGER_SEGMENT_EVENT_LIMIT;
        const availableRecordCount = Math.min(records.length, requiredRecordCount);
        for (let index = 0; index < availableRecordCount; index += 1) {
          const record3 = records[index];
          const event = parseCommittedEventRecord(record3, committedEventCount + 1);
          assertCommittedEventIntegrity(event, previousHash, this.project_id, record3.segment);
          committedEventCount += 1;
          previousHash = event.event_hash;
          finalEvent = event;
          headRecord = record3;
          committedEvents.push({ event, segment: record3.segment });
        }
        assertRequiredRecordCount(records, requiredRecordCount, firstSequence, segment);
        if (segmentNumber2 < headSegmentNumber && records.length > requiredRecordCount) {
          parseCommittedEventRecord(records[requiredRecordCount], committedEventCount + 1);
        }
      }
      if (!finalEvent || finalEvent.event_id !== head.event_id || finalEvent.event_hash !== head.event_hash || finalEvent.sequence !== head.sequence) {
        throw new LedgerDataError(
          "HEAD_EVENT_MISMATCH",
          "Ledger head does not name the final committed event.",
          head.sequence,
          head.segment
        );
      }
      let erasureState;
      try {
        erasureState = await collectCommittedErasureState(
          this,
          committedEvents.map(({ event }) => event)
        );
      } catch (error2) {
        const tombstone = committedEvents.find(({ event }) => event.event_type === "mutation_erased");
        committedEventCount = Math.max(0, (tombstone?.event.sequence ?? 1) - 1);
        throw new LedgerDataError(
          "PAYLOAD_INVALID",
          `Committed erasure tombstone is unavailable or invalid: ${messageFrom4(error2)}`,
          tombstone?.event.sequence,
          tombstone?.segment
        );
      }
      const erased = new Set(erasureState.erased_payload_hashes);
      committedEventCount = 0;
      for (const { event, segment } of committedEvents) {
        try {
          await this.readPayload(event.payload_hash);
        } catch (error2) {
          const erasedAndMissing = erased.has(event.payload_hash) && !erasureState.tombstone_payload_hashes.has(event.payload_hash) && isMissingErasedPayloadError(error2, event.payload_hash);
          if (!erasedAndMissing) {
            throw new LedgerDataError(
              "PAYLOAD_INVALID",
              `Ledger sequence ${event.sequence} payload is unavailable or invalid: ${messageFrom4(error2)}`,
              event.sequence,
              segment
            );
          }
        }
        committedEventCount += 1;
      }
    } catch (error2) {
      const ledgerError = asLedgerDataError(error2);
      return {
        verification: invalidVerification(
          head,
          committedEventCount,
          "unknown",
          ledgerError.code,
          ledgerError.message,
          ledgerError.sequence,
          ledgerError.segment
        ),
        events: []
      };
    }
    if (!headRecord) {
      return {
        verification: invalidVerification(
          head,
          committedEventCount,
          "unknown",
          "HEAD_EVENT_MISMATCH",
          "Ledger head does not name the final committed event.",
          head.sequence,
          head.segment
        ),
        events: []
      };
    }
    const tailState = await this.inspectUncommittedTail(head, headRecord);
    return {
      verification: {
        valid: true,
        head,
        committed_event_count: committedEventCount,
        tail_state: tailState,
        error: null
      },
      events: committedEvents.map(({ event }) => event)
    };
  }
  async removePayloadHashes(hashes) {
    const removed = [];
    for (const hash2 of hashes) {
      assertPayloadHash(hash2);
      const target = resolveContainedPath2(this.paths.root, "payloads", `${hash2}.json`);
      try {
        await this.file_operations.rm(target);
        removed.push(hash2);
      } catch (error2) {
        if (!isNodeError6(error2, "ENOENT")) {
          throw new Error(`Failed to remove committed payload ${hash2}: ${messageFrom4(error2)}`, {
            cause: error2
          });
        }
      }
    }
    if (removed.length > 0) await this.file_operations.sync_directory(this.paths.payloads);
    return removed;
  }
  async createLayout() {
    await Promise.all(STORAGE_DIRECTORIES.map(async (name) => {
      await mkdir6(resolveContainedPath2(this.paths.root, name), { recursive: true });
    }));
  }
  async writePayload(hash2, envelope) {
    const target = resolveContainedPath2(this.paths.root, "payloads", `${hash2}.json`);
    const bytes = Buffer.from(`${canonicalJson(envelope)}
`, "utf8");
    const temporary = resolveContainedPath2(
      this.paths.root,
      "payloads",
      `.${basename4(target)}.${process.pid}.${randomUUID6()}.tmp`
    );
    let handle;
    let operationError;
    let operationFailed = false;
    try {
      handle = await this.file_operations.open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = void 0;
      try {
        await this.file_operations.link(temporary, target);
      } catch (error2) {
        if (!isNodeError6(error2, "EEXIST")) throw error2;
        const existing = await readFile6(target);
        if (!existing.equals(bytes)) throw new Error(`PAYLOAD_HASH_COLLISION:${hash2}`);
      }
      await this.file_operations.sync_directory(this.paths.payloads);
    } catch (error2) {
      operationError = error2;
      operationFailed = true;
    }
    const cleanupErrors = await cleanupTemporary(
      handle,
      temporary,
      this.file_operations.rm
    );
    if (operationFailed) {
      throw errorWithCleanup2(
        `Failed to publish payload ${hash2}`,
        operationError,
        "payload temporary cleanup failed",
        cleanupErrors
      );
    }
    if (cleanupErrors.length > 0) {
      throw cleanupOnlyError(`Failed to publish payload ${hash2}`, cleanupErrors);
    }
  }
  async appendEvent(segment, event) {
    assertSafeSegmentName(segment);
    const target = resolveContainedPath2(this.paths.root, "ledger", segment);
    let handle;
    let operationError;
    let operationFailed = false;
    try {
      handle = await this.file_operations.open(target, "a");
      await handle.writeFile(`${canonicalJson(event)}
`, "utf8");
      await handle.sync();
      await handle.close();
      handle = void 0;
      await this.file_operations.sync_directory(this.paths.ledger);
    } catch (error2) {
      operationError = error2;
      operationFailed = true;
    }
    const cleanupErrors = await closeHandle(handle);
    if (operationFailed) {
      throw errorWithCleanup2(
        `Failed to append ledger event ${event.sequence}`,
        operationError,
        "ledger handle cleanup failed",
        cleanupErrors
      );
    }
    if (cleanupErrors.length > 0) {
      throw cleanupOnlyError(`Failed to append ledger event ${event.sequence}`, cleanupErrors);
    }
  }
  async commitHead(head) {
    const bytes = Buffer.from(`${canonicalJson(head)}
`, "utf8");
    const temporary = resolveContainedPath2(
      this.paths.root,
      "ledger",
      `.${HEAD_FILENAME}.${process.pid}.${randomUUID6()}.tmp`
    );
    let handle;
    let operationError;
    let operationFailed = false;
    let committed = false;
    try {
      handle = await this.file_operations.open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = void 0;
      await this.file_operations.rename(temporary, this.paths.head);
      committed = true;
    } catch (error2) {
      operationError = error2;
      operationFailed = true;
    }
    let metadataDegraded = false;
    if (committed) {
      try {
        await this.file_operations.sync_directory(this.paths.ledger);
      } catch {
        metadataDegraded = true;
      }
    }
    const cleanupErrors = await cleanupTemporary(
      handle,
      temporary,
      this.file_operations.rm
    );
    if (committed) return metadataDegraded || cleanupErrors.length > 0;
    if (operationFailed) {
      throw errorWithCleanup2(
        `Failed to commit ledger head ${head.sequence}`,
        operationError,
        "head temporary cleanup failed",
        cleanupErrors
      );
    }
    throw cleanupOnlyError(`Failed to commit ledger head ${head.sequence}`, cleanupErrors);
  }
  async scanCommittedSegments(head) {
    const committed = [];
    let headRecord;
    let previousHash = null;
    const headSegmentNumber = requiredHeadSegmentNumber(head);
    for (let segmentNumber2 = 1; segmentNumber2 <= headSegmentNumber; segmentNumber2 += 1) {
      const segment = segmentNameForNumber(segmentNumber2);
      const firstSequence = committed.length + 1;
      const records = await this.readRequiredSegmentRecords(segment, firstSequence);
      const requiredRecordCount = segmentNumber2 === headSegmentNumber ? head.sequence - committed.length : LEDGER_SEGMENT_EVENT_LIMIT;
      const availableRecordCount = Math.min(records.length, requiredRecordCount);
      for (let index = 0; index < availableRecordCount; index += 1) {
        const record3 = records[index];
        const event = parseCommittedEventRecord(record3, committed.length + 1);
        assertCommittedEventIntegrity(event, previousHash, this.project_id, record3.segment);
        committed.push({ event, segment: record3.segment });
        headRecord = record3;
        previousHash = event.event_hash;
      }
      assertRequiredRecordCount(records, requiredRecordCount, firstSequence, segment);
      if (segmentNumber2 < headSegmentNumber && records.length > requiredRecordCount) {
        parseCommittedEventRecord(records[requiredRecordCount], committed.length + 1);
      }
    }
    const finalEvent = committed.at(-1)?.event;
    if (!finalEvent || finalEvent.event_id !== head.event_id || finalEvent.event_hash !== head.event_hash || finalEvent.sequence !== head.sequence || !headRecord) {
      throw new LedgerDataError(
        "HEAD_EVENT_MISMATCH",
        "Ledger head does not name the final committed event.",
        head.sequence,
        head.segment
      );
    }
    return { committed, head_record: headRecord };
  }
  async readRequiredSegmentRecords(segment, firstSequence) {
    const target = resolveContainedPath2(this.paths.root, "ledger", segment);
    let raw;
    try {
      raw = await readFile6(target, "utf8");
    } catch (error2) {
      if (isNodeError6(error2, "ENOENT")) {
        throw new LedgerDataError(
          "MISSING_COMMITTED_SEGMENT",
          `Required committed ledger segment ${segment} is missing.`,
          firstSequence,
          segment
        );
      }
      throw new LedgerDataError(
        "COMMITTED_SEGMENT_READ_FAILED",
        `Failed to read required committed ledger segment ${segment}: ${messageFrom4(error2)}`,
        firstSequence,
        segment
      );
    }
    return segmentRecords(segment, raw);
  }
  async inspectUncommittedTail(head, headRecord) {
    const headSegmentNumber = safeSegmentNumber(head.segment);
    if (headSegmentNumber === null) return "corrupt_uncommitted_tail";
    let records;
    try {
      records = await this.readSegmentRecords(void 0, headSegmentNumber);
    } catch {
      return "corrupt_uncommitted_tail";
    }
    const tailRecords = records.filter((record3) => record3.segment !== headRecord.segment || record3.line > headRecord.line);
    if (tailRecords.length === 0) return "clean";
    let previousHash = head.event_hash;
    let sequence = head.sequence + 1;
    for (const record3 of tailRecords) {
      if (record3.text.length === 0 || !record3.terminated) return "corrupt_uncommitted_tail";
      try {
        const event = parseEventRecord(record3, sequence);
        const { event_hash: eventHash, ...eventWithoutHash } = event;
        if (event.sequence !== sequence || event.previous_event_hash !== previousHash || event.project_id !== this.project_id || event.schema_version !== KERNEL_SCHEMA_VERSION || record3.segment !== ledgerSegmentNameForSequence(event.sequence) || sha256Canonical(eventWithoutHash) !== eventHash) {
          return "corrupt_uncommitted_tail";
        }
        sequence += 1;
        previousHash = eventHash;
      } catch {
        return "corrupt_uncommitted_tail";
      }
    }
    return "uncommitted_tail";
  }
  async inspectHeadlessTail() {
    let records;
    try {
      records = await this.readSegmentRecords();
    } catch {
      return "corrupt_uncommitted_tail";
    }
    if (records.length === 0) return "clean";
    let previousHash = null;
    let sequence = 1;
    for (const record3 of records) {
      if (record3.text.length === 0 || !record3.terminated) return "corrupt_uncommitted_tail";
      try {
        const event = parseEventRecord(record3, sequence);
        const { event_hash: eventHash, ...eventWithoutHash } = event;
        if (event.sequence !== sequence || event.previous_event_hash !== previousHash || event.project_id !== this.project_id || event.schema_version !== KERNEL_SCHEMA_VERSION || record3.segment !== ledgerSegmentNameForSequence(event.sequence) || sha256Canonical(eventWithoutHash) !== eventHash) {
          return "corrupt_uncommitted_tail";
        }
        sequence += 1;
        previousHash = eventHash;
      } catch {
        return "corrupt_uncommitted_tail";
      }
    }
    return "uncommitted_tail";
  }
  async readSegmentRecords(maxSegmentNumber, minSegmentNumber) {
    let names;
    try {
      names = (await readdir4(this.paths.ledger)).filter((name) => {
        const number3 = safeSegmentNumber(name);
        return number3 !== null && (minSegmentNumber === void 0 || number3 >= minSegmentNumber) && (maxSegmentNumber === void 0 || number3 <= maxSegmentNumber);
      }).sort(compareSegmentNames);
    } catch (error2) {
      if (isNodeError6(error2, "ENOENT")) return [];
      throw new LedgerDataError(
        "LEDGER_READ_FAILED",
        `Failed to list ledger segments: ${messageFrom4(error2)}`
      );
    }
    const records = [];
    for (const name of names) {
      const target = resolveContainedPath2(this.paths.root, "ledger", name);
      let raw;
      try {
        raw = await readFile6(target, "utf8");
      } catch (error2) {
        throw new LedgerDataError(
          "LEDGER_READ_FAILED",
          `Failed to read ledger segment ${name}: ${messageFrom4(error2)}`,
          void 0,
          name
        );
      }
      records.push(...segmentRecords(name, raw));
    }
    return records;
  }
};
async function syncDirectory3(path) {
  let handle;
  let operationError;
  let operationFailed = false;
  try {
    handle = await open5(path, "r");
    await handle.sync();
  } catch (error2) {
    if (!isUnsupportedWindowsDirectorySyncError5(error2)) {
      operationError = error2;
      operationFailed = true;
    }
  }
  const cleanupErrors = await closeHandle(handle);
  if (operationFailed) {
    throw errorWithCleanup2(
      `Failed to sync directory ${path}`,
      operationError,
      "directory handle cleanup failed",
      cleanupErrors
    );
  }
  if (cleanupErrors.length > 0) {
    throw cleanupOnlyError(`Failed to sync directory ${path}`, cleanupErrors);
  }
}
async function cleanupTemporary(handle, temporary, remove) {
  const cleanupErrors = await closeHandle(handle);
  try {
    await remove(temporary, { force: true });
  } catch (error2) {
    cleanupErrors.push(error2);
  }
  return cleanupErrors;
}
async function closeHandle(handle) {
  if (!handle) return [];
  try {
    await handle.close();
    return [];
  } catch (error2) {
    return [error2];
  }
}
function errorWithCleanup2(prefix, primaryError, cleanupLabel, cleanupErrors) {
  const cleanupSuffix = cleanupErrors.length === 0 ? "" : `; ${cleanupLabel}: ${cleanupErrors.map(messageFrom4).join("; ")}`;
  return new Error(`${prefix}: ${messageFrom4(primaryError)}${cleanupSuffix}`, {
    cause: primaryError
  });
}
function cleanupOnlyError(prefix, cleanupErrors) {
  const details = cleanupErrors.length === 0 ? "cleanup did not complete" : cleanupErrors.map(messageFrom4).join("; ");
  return new Error(`${prefix}: cleanup failed: ${details}`, {
    cause: cleanupErrors[0]
  });
}
function recoveryEventInput(recovery) {
  if (!recovery.pending_recovery) {
    throw new Error("Recovered ledger operation is missing its pending journal.");
  }
  return {
    event_type: "ledger_recovered",
    payload: recoveryEventPayload(recovery.pending_recovery),
    expected_head: recovery.restored_head?.event_hash ?? null,
    git_anchor: null
  };
}
function validatePayloadHashes(hashes) {
  if (!Array.isArray(hashes)) throw new Error("Payload hashes must be an array.");
  const unique = /* @__PURE__ */ new Set();
  for (const hash2 of hashes) {
    assertPayloadHash(hash2);
    unique.add(hash2);
  }
  return [...unique];
}
function staleLedgerHead(currentHead) {
  return new LedgerWriteError(
    "STALE_LEDGER_HEAD",
    `STALE_LEDGER_HEAD:current_head=${headLabel(currentHead)}`,
    currentHead,
    false
  );
}
function committedFailpointError(name, head, cause) {
  return new LedgerWriteError(
    "INJECTED_FAILURE",
    `INJECTED_FAILURE:${name};LEDGER_COMMITTED;current_head=${head.event_hash};${messageFrom4(cause)}`,
    head,
    true,
    { cause }
  );
}
function headLabel(head) {
  return head?.event_hash ?? "null";
}
function ledgerSegmentNameForSequence(sequence) {
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Ledger sequence must be a positive safe integer.");
  }
  const segmentNumber2 = Math.floor((sequence - 1) / LEDGER_SEGMENT_EVENT_LIMIT) + 1;
  return `events-${String(segmentNumber2).padStart(6, "0")}.jsonl`;
}
function requiredHeadSegmentNumber(head) {
  const expectedSegment = ledgerSegmentNameForSequence(head.sequence);
  const segmentNumber2 = safeSegmentNumber(head.segment);
  if (segmentNumber2 === null || head.segment !== expectedSegment) {
    throw new LedgerDataError(
      "HEAD_SEGMENT_MISMATCH",
      `Ledger head segment ${head.segment} does not match sequence ${head.sequence}.`,
      head.sequence,
      head.segment
    );
  }
  return segmentNumber2;
}
function segmentNameForNumber(segmentNumber2) {
  const firstSequence = (segmentNumber2 - 1) * LEDGER_SEGMENT_EVENT_LIMIT + 1;
  return ledgerSegmentNameForSequence(firstSequence);
}
function createLedgerPaths(root) {
  return {
    root,
    ledger: resolveContainedPath2(root, "ledger"),
    checkpoints: resolveContainedPath2(root, "checkpoints"),
    indexes: resolveContainedPath2(root, "indexes"),
    payloads: resolveContainedPath2(root, "payloads"),
    quarantine: resolveContainedPath2(root, "quarantine"),
    backups: resolveContainedPath2(root, "backups"),
    head: resolveContainedPath2(root, "ledger", HEAD_FILENAME)
  };
}
function validateAppendInput(input) {
  if (typeof input.event_type !== "string" || input.event_type.length === 0) {
    throw new Error("Ledger event_type must be a nonempty string.");
  }
  if (input.expected_head !== null && typeof input.expected_head !== "string") {
    throw new Error("Ledger expected_head must be a string or null.");
  }
  if (input.git_anchor !== null && typeof input.git_anchor !== "string") {
    throw new Error("Ledger git_anchor must be a string or null.");
  }
  if (typeof input.payload === "function" && input.payload.length > 1) {
    throw new Error("Ledger payload factory accepts only event_id.");
  }
}
function validateHead(value) {
  assertExactObjectKeys(value, ["event_hash", "event_id", "segment", "sequence"], "ledger head");
  const head = value;
  if (!Number.isSafeInteger(head.sequence) || Number(head.sequence) <= 0) {
    throw new Error("sequence must be a positive safe integer");
  }
  if (typeof head.event_id !== "string" || !UUID_PATTERN.test(head.event_id)) {
    throw new Error("event_id must be an RFC-style UUID");
  }
  if (typeof head.event_hash !== "string" || !HASH_PATTERN5.test(head.event_hash)) {
    throw new Error("event_hash must be a lowercase SHA-256 hash");
  }
  if (typeof head.segment !== "string") throw new Error("segment must be a string");
  assertSafeSegmentName(head.segment);
  return {
    sequence: Number(head.sequence),
    event_id: head.event_id,
    event_hash: head.event_hash,
    segment: head.segment
  };
}
function validatePayloadEnvelope(value, hash2) {
  try {
    assertExactObjectKeys(value, ["payload_id", "schema_version", "value"], "payload envelope");
    const envelope = value;
    if (typeof envelope.payload_id !== "string" || !UUID_PATTERN.test(envelope.payload_id)) {
      throw new Error("payload_id must be an RFC-style UUID");
    }
    if (envelope.schema_version !== KERNEL_SCHEMA_VERSION) {
      throw new Error(`schema_version must be ${KERNEL_SCHEMA_VERSION}`);
    }
    return {
      payload_id: envelope.payload_id,
      schema_version: KERNEL_SCHEMA_VERSION,
      value: envelope.value
    };
  } catch (error2) {
    throw new Error(`PAYLOAD_INVALID:${hash2}:${messageFrom4(error2)}`, { cause: error2 });
  }
}
function parseEventRecord(record3, expectedSequence) {
  let value;
  try {
    value = JSON.parse(record3.text);
  } catch (error2) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Ledger record ${record3.segment}:${record3.line} is malformed JSON.`,
      expectedSequence,
      record3.segment
    );
  }
  try {
    return validateEvent(value);
  } catch (error2) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Ledger record ${record3.segment}:${record3.line} is invalid: ${messageFrom4(error2)}`,
      expectedSequence,
      record3.segment
    );
  }
}
function parseCommittedEventRecord(record3, expectedSequence) {
  if (record3.text.length === 0 || !record3.terminated) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Committed ledger record ${record3.segment}:${record3.line} is incomplete.`,
      expectedSequence,
      record3.segment
    );
  }
  const event = parseEventRecord(record3, expectedSequence);
  if (event.sequence !== expectedSequence) {
    throw new LedgerDataError(
      "EVENT_SEQUENCE_MISMATCH",
      `Expected ledger sequence ${expectedSequence}, received ${event.sequence}.`,
      event.sequence,
      record3.segment
    );
  }
  const expectedSegment = ledgerSegmentNameForSequence(event.sequence);
  if (record3.segment !== expectedSegment) {
    throw new LedgerDataError(
      "EVENT_SEGMENT_MISMATCH",
      `Ledger sequence ${event.sequence} is stored in ${record3.segment}, expected ${expectedSegment}.`,
      event.sequence,
      record3.segment
    );
  }
  return event;
}
function assertRequiredRecordCount(records, requiredRecordCount, firstSequence, segment) {
  if (records.length >= requiredRecordCount) return;
  const missingSequence = firstSequence + records.length;
  throw new LedgerDataError(
    "MISSING_COMMITTED_RECORD",
    `Required committed ledger sequence ${missingSequence} is missing from ${segment}.`,
    missingSequence,
    segment
  );
}
function segmentRecords(segment, raw) {
  const lines = raw.split("\n");
  const finalIndex = lines.length - 1;
  const records = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (index === finalIndex && lines[index] === "" && raw.endsWith("\n")) continue;
    records.push({
      text: lines[index],
      terminated: index < finalIndex,
      segment,
      line: index + 1
    });
  }
  return records;
}
function validateEvent(value) {
  const hasDecisionBinding = !!value && typeof value === "object" && !Array.isArray(value) && Object.hasOwn(value, "decision_binding");
  assertExactObjectKeys(
    value,
    hasDecisionBinding ? [...LEDGER_EVENT_KEYS, "decision_binding"] : [...LEDGER_EVENT_KEYS],
    "ledger event"
  );
  const event = value;
  if (typeof event.event_id !== "string" || !UUID_PATTERN.test(event.event_id)) {
    throw new Error("event_id must be an RFC-style UUID");
  }
  if (!Number.isSafeInteger(event.sequence) || Number(event.sequence) <= 0) {
    throw new Error("sequence must be a positive safe integer");
  }
  if (typeof event.event_type !== "string" || event.event_type.length === 0) {
    throw new Error("event_type must be nonempty");
  }
  if (typeof event.project_id !== "string" || !UUID_PATTERN.test(event.project_id)) {
    throw new Error("project_id must be an RFC-style UUID");
  }
  if (event.previous_event_hash !== null && (typeof event.previous_event_hash !== "string" || !HASH_PATTERN5.test(event.previous_event_hash))) {
    throw new Error("previous_event_hash must be a lowercase SHA-256 hash or null");
  }
  if (typeof event.payload_hash !== "string" || !HASH_PATTERN5.test(event.payload_hash)) {
    throw new Error("payload_hash must be a lowercase SHA-256 hash");
  }
  if (event.git_anchor !== null && typeof event.git_anchor !== "string") {
    throw new Error("git_anchor must be a string or null");
  }
  if (typeof event.recorded_at !== "string" || !Number.isFinite(Date.parse(event.recorded_at))) {
    throw new Error("recorded_at must be an ISO timestamp");
  }
  if (event.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new Error(`schema_version must be ${KERNEL_SCHEMA_VERSION}`);
  }
  if (typeof event.event_hash !== "string" || !HASH_PATTERN5.test(event.event_hash)) {
    throw new Error("event_hash must be a lowercase SHA-256 hash");
  }
  const decisionBinding = hasDecisionBinding ? validateDecisionBinding(event.decision_binding, event.event_type, event.event_id) : void 0;
  return {
    event_id: event.event_id,
    sequence: Number(event.sequence),
    event_type: event.event_type,
    project_id: event.project_id,
    previous_event_hash: event.previous_event_hash,
    payload_hash: event.payload_hash,
    ...decisionBinding === void 0 ? {} : { decision_binding: decisionBinding },
    git_anchor: event.git_anchor,
    recorded_at: event.recorded_at,
    schema_version: KERNEL_SCHEMA_VERSION,
    event_hash: event.event_hash
  };
}
function validateDecisionBinding(value, eventType, eventId) {
  const hasTargetBinding = !!value && typeof value === "object" && !Array.isArray(value) && (Object.hasOwn(value, "gene_id") || Object.hasOwn(value, "semantic_key"));
  assertExactObjectKeys(value, [
    "action",
    "decision_event_id",
    "outcome",
    "proposal_hash",
    "proposal_id",
    ...hasTargetBinding ? ["gene_id", "semantic_key"] : []
  ], "decision binding");
  const binding = value;
  const proposalId = requiredDecisionBindingString(binding.proposal_id, "proposal_id");
  const proposalHash = requiredDecisionBindingString(binding.proposal_hash, "proposal_hash");
  const action = requiredProposalAction(binding.action);
  const outcome = requiredDecisionOutcome(binding.outcome);
  if (typeof binding.decision_event_id !== "string" || !UUID_PATTERN.test(binding.decision_event_id)) {
    throw new Error("decision binding decision_event_id must be an RFC-style UUID");
  }
  if (binding.decision_event_id !== eventId) {
    throw new Error("decision binding decision_event_id must match event_id");
  }
  const eventOutcome = typeof eventType === "string" ? decisionOutcomeForEventType(eventType) : null;
  if (eventOutcome !== outcome) {
    throw new Error("decision binding outcome must match event_type");
  }
  const requiredAction3 = outcomeAction2(outcome);
  if (requiredAction3 !== null && action !== requiredAction3) {
    throw new Error("decision binding action must match outcome");
  }
  const geneId = hasTargetBinding ? requiredDecisionBindingString(binding.gene_id, "gene_id") : void 0;
  const semanticKey2 = hasTargetBinding ? requiredDecisionBindingString(binding.semantic_key, "semantic_key") : void 0;
  return {
    proposal_id: proposalId,
    proposal_hash: proposalHash,
    action,
    outcome,
    decision_event_id: binding.decision_event_id,
    ...geneId === void 0 ? {} : { gene_id: geneId },
    ...semanticKey2 === void 0 ? {} : { semantic_key: semanticKey2 }
  };
}
function decisionProposalIdentity(value) {
  const payload = asRecord2(value, "decision payload");
  return {
    proposal_id: requiredDecisionBindingString(payload.proposal_id, "proposal_id"),
    proposal_hash: requiredDecisionBindingString(payload.proposal_hash, "proposal_hash")
  };
}
function mutationProposalRecord(value) {
  const payload = asRecord2(value, "mutation proposal payload");
  return asRecord2(payload.proposal ?? value, "mutation proposal");
}
function decisionProposalTarget(proposal, action) {
  const semanticKey2 = requiredDecisionBindingString(proposal.semantic_key, "semantic_key");
  if (action === "introduce" || action === "supersede") {
    const candidate2 = asRecord2(proposal.candidate_gene, "mutation proposal candidate_gene");
    const candidateSemanticKey = requiredDecisionBindingString(
      candidate2.semantic_key,
      "candidate semantic_key"
    );
    if (candidateSemanticKey !== semanticKey2) {
      throw new Error("decision binding candidate semantic_key must match proposal");
    }
    return {
      gene_id: requiredDecisionBindingString(candidate2.gene_id, "gene_id"),
      semantic_key: semanticKey2
    };
  }
  return {
    gene_id: requiredDecisionBindingString(proposal.target_gene_id, "gene_id"),
    semantic_key: semanticKey2
  };
}
function requiredDecisionBindingString(value, label) {
  if (typeof value !== "string" || value.length === 0 || Buffer.byteLength(value, "utf8") > MAX_DECISION_BINDING_STRING_BYTES) {
    throw new Error(
      `decision binding ${label} must be a nonempty string of at most ${MAX_DECISION_BINDING_STRING_BYTES} UTF-8 bytes`
    );
  }
  return value;
}
function requiredProposalAction(value) {
  if (typeof value !== "string" || !PROPOSAL_ACTIONS2.has(value)) {
    throw new Error("decision binding action is invalid");
  }
  return value;
}
function requiredDecisionOutcome(value) {
  if (typeof value !== "string" || !DECISION_OUTCOMES2.has(value)) {
    throw new Error("decision binding outcome is invalid");
  }
  return value;
}
function decisionOutcomeForEventType(eventType) {
  switch (eventType) {
    case "mutation_accepted":
      return "accepted";
    case "mutation_rejected":
      return "rejected";
    case "mutation_superseded":
      return "superseded";
    case "mutation_revoked":
      return "revoked";
    default:
      return null;
  }
}
function outcomeAction2(outcome) {
  switch (outcome) {
    case "accepted":
      return "introduce";
    case "superseded":
      return "supersede";
    case "revoked":
      return "revoke";
    case "rejected":
      return null;
  }
}
function asRecord2(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value;
}
function assertExactObjectKeys(value, keys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unexpected or missing fields`);
  }
}
function assertSafeSegmentName(name) {
  if (safeSegmentNumber(name) === null) {
    throw new Error(`unsafe ledger segment name ${name}`);
  }
}
function compareSegmentNames(left, right) {
  const leftNumber = safeSegmentNumber(left) ?? 0;
  const rightNumber = safeSegmentNumber(right) ?? 0;
  return leftNumber - rightNumber || (left < right ? -1 : left > right ? 1 : 0);
}
function safeSegmentNumber(name) {
  const match = SEGMENT_PATTERN3.exec(name);
  if (!match) return null;
  const number3 = Number(match[1]);
  if (!Number.isSafeInteger(number3) || number3 <= 0) return null;
  return name === `events-${String(number3).padStart(6, "0")}.jsonl` ? number3 : null;
}
function resolveContainedPath2(root, ...parts) {
  const target = resolve6(root, ...parts);
  const relativePath = relative5(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep5}`) || isAbsolute5(relativePath)) {
    throw new Error(`Ledger path escapes project storage root ${root}.`);
  }
  return target;
}
function invalidVerification(head, committedEventCount, tailState, code, message, sequence, segment) {
  return {
    valid: false,
    head,
    committed_event_count: committedEventCount,
    tail_state: tailState,
    error: {
      code,
      message,
      ...sequence === void 0 ? {} : { sequence },
      ...segment === void 0 ? {} : { segment }
    }
  };
}
function asLedgerDataError(error2) {
  return error2 instanceof LedgerDataError ? error2 : new LedgerDataError("LEDGER_READ_FAILED", messageFrom4(error2));
}
function isNodeError6(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function isUnsupportedWindowsDirectorySyncError5(error2) {
  return process.platform === "win32" && error2 instanceof Error && "code" in error2 && typeof error2.code === "string" && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES5.has(error2.code);
}
function messageFrom4(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}

// src/kernel/mutationService.ts
var UUID_PATTERN2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var HASH_PATTERN6 = /^[0-9a-f]{64}$/;
var SEMANTIC_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
var AUTHORITY_KEYS = ["actor_ref", "confirmation_ref", "type"];
var GENE_KEYS = [
  "evidence_refs",
  "expression_predicates",
  "gene_id",
  "git_anchor",
  "kind",
  "regulates",
  "relationships",
  "scope",
  "semantic_key",
  "statement"
];
var DECISION_FOR_ACTION = {
  introduce: "accept",
  supersede: "supersede",
  revoke: "revoke",
  erase: "erase"
};
var EVENT_FOR_DECISION = {
  accept: "mutation_accepted",
  reject: "mutation_rejected",
  supersede: "mutation_superseded",
  revoke: "mutation_revoked",
  erase: "mutation_erased"
};
var STATUS_FOR_DECISION = {
  accept: "accepted",
  reject: "rejected",
  supersede: "superseded",
  revoke: "revoked",
  erase: "erased"
};
var MutationService = class {
  ledger;
  project_id;
  random_uuid;
  constructor(options) {
    assertUuid(options.project_id, "PROJECT_ID_INVALID");
    this.ledger = options.ledger;
    this.project_id = options.project_id;
    this.random_uuid = options.random_uuid ?? randomUUID7;
  }
  async propose(input) {
    const sensitiveMatches = detectSensitiveData(input);
    if (sensitiveMatches.length > 0) {
      const expectedHead = requiredHash4(input.expected_head, "EXPECTED_HEAD_INVALID");
      await this.assertCurrentHead(expectedHead);
      assertNoPendingProposal((await this.loadState()).state);
      const append = await this.appendWithCommittedResult({
        event_type: "sensitive_payload_rejected",
        payload: {
          operation: "mutation_proposal",
          code: "SENSITIVE_PAYLOAD_REJECTED",
          detected_kinds: [...new Set(sensitiveMatches.map(({ kind }) => kind))].sort()
        },
        expected_head: expectedHead,
        git_anchor: null
      });
      return {
        status: "rejected_sensitive_payload",
        proposal_id: null,
        proposal_hash: null,
        ledger_head: append.head.event_hash,
        diagnostics: append.post_commit_degraded ? ["post_commit_degraded"] : []
      };
    }
    const candidate2 = validateProposalInput(input);
    await this.assertCurrentHead(candidate2.expected_head);
    const snapshot2 = await this.loadState();
    assertNoPendingProposal(snapshot2.state);
    assertProposalTransition(candidate2, snapshot2.state);
    assertProposalErasabilityBudget(candidate2, snapshot2);
    const proposalId = this.random_uuid();
    assertUuid(proposalId, "PROPOSAL_ID_INVALID");
    let proposal = null;
    const appendInput = {
      event_type: "mutation_proposed",
      payload: (eventId) => {
        const withoutHash = {
          proposal_id: proposalId,
          project_id: this.project_id,
          expected_head: candidate2.expected_head,
          action: candidate2.action,
          semantic_key: candidate2.semantic_key,
          candidate_gene: candidate2.candidate_gene,
          target_gene_id: candidate2.target_gene_id,
          relationships: candidate2.relationships,
          evidence_refs: candidate2.evidence_refs,
          git_anchor: candidate2.git_anchor,
          authority: candidate2.authority,
          created_event_id: eventId
        };
        proposal = {
          ...withoutHash,
          proposal_hash: sha256Canonical(withoutHash)
        };
        return { proposal };
      },
      expected_head: candidate2.expected_head,
      git_anchor: candidate2.git_anchor
    };
    const appended = await this.appendWithCommittedResult(appendInput);
    const createdProposal = requiredCreatedProposal(proposal);
    return {
      status: "proposed",
      proposal_id: createdProposal.proposal_id,
      proposal_hash: createdProposal.proposal_hash,
      ledger_head: appended.head.event_hash,
      diagnostics: appended.post_commit_degraded ? ["post_commit_degraded"] : []
    };
  }
  async decide(input) {
    if (detectSensitiveData(input).length > 0) {
      throw new Error("SENSITIVE_PAYLOAD_REJECTED");
    }
    const decision = validateDecisionInput(input);
    await this.assertCurrentHead(decision.expected_head);
    const snapshot2 = await this.loadState();
    const proposalState = requiredPendingProposal(snapshot2.state, decision.proposal_id);
    const proposal = proposalState.proposal;
    if (proposal.proposal_hash !== decision.proposal_hash) {
      throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
    }
    assertCanonicalProposal(proposal);
    const proposalEvent = requiredProposalEvent(snapshot2.events, proposalState);
    if (decision.expected_head !== proposalEvent.event_hash) {
      throw new Error(
        `PROPOSAL_HEAD_MISMATCH:${proposal.proposal_id}:expected=${proposalEvent.event_hash}`
      );
    }
    const requiredDecision = DECISION_FOR_ACTION[proposal.action];
    if (decision.decision !== "reject" && decision.decision !== requiredDecision) {
      throw new Error(
        `PROPOSAL_DECISION_MISMATCH:${proposal.proposal_id}:${proposal.action}:${decision.decision}`
      );
    }
    assertDecisionErasabilityBudget(proposalState, decision.decision, snapshot2);
    const payload = decisionPayload(
      decision,
      proposalState,
      snapshot2
    );
    const appendInput = {
      event_type: EVENT_FOR_DECISION[decision.decision],
      payload,
      expected_head: decision.expected_head,
      git_anchor: proposal.git_anchor
    };
    const appended = await this.appendWithCommittedResult(appendInput);
    return {
      status: STATUS_FOR_DECISION[decision.decision],
      proposal_id: proposal.proposal_id,
      affected_gene_ids: affectedGeneIds(proposal, decision.decision),
      ledger_head: appended.head.event_hash,
      index_degraded: appended.post_commit_degraded
    };
  }
  async loadState() {
    const events = await this.ledger.readCommittedEvents();
    const state = await reduceKernelState(events, async (hash2) => (await this.ledger.readPayload(hash2)).value);
    return { events, state };
  }
  async assertCurrentHead(expectedHead) {
    const current = await this.ledger.readHead();
    if (current?.event_hash !== expectedHead) {
      throw new Error(`STALE_LEDGER_HEAD:current_head=${current?.event_hash ?? "null"}`);
    }
  }
  async appendWithCommittedResult(input) {
    try {
      return await this.ledger.append(input);
    } catch (error2) {
      if (!(error2 instanceof LedgerWriteError) || !error2.committed || !error2.current_head) {
        throw error2;
      }
      const event = (await this.ledger.readCommittedEvents()).find(
        ({ event_id }) => event_id === error2.current_head?.event_id
      );
      if (!event || !await this.committedEventMatchesInput(event, input)) {
        throw new LedgerWriteError(
          "LEDGER_RETRY_REQUIRED",
          `LEDGER_RETRY_REQUIRED:current_head=${error2.current_head.event_hash}`,
          error2.current_head,
          false,
          { cause: error2 }
        );
      }
      return {
        event,
        head: error2.current_head,
        payload_hash: event.payload_hash,
        post_commit_degraded: true
      };
    }
  }
  async committedEventMatchesInput(event, input) {
    if (event.event_type !== input.event_type || event.git_anchor !== input.git_anchor) {
      return false;
    }
    try {
      const expectedPayload = typeof input.payload === "function" ? input.payload(event.event_id) : input.payload;
      const actualPayload = (await this.ledger.readPayload(event.payload_hash)).value;
      return canonicalJson(actualPayload) === canonicalJson(expectedPayload);
    } catch {
      return false;
    }
  }
};
function validateProposalInput(input) {
  assertPlainRecord(input, "PROPOSAL_INPUT_INVALID");
  assertOnlyKeys2(input, [
    "action",
    "authority",
    "candidate_gene",
    "evidence_refs",
    "expected_head",
    "git_anchor",
    "relationships",
    "semantic_key",
    "target_gene_id"
  ], "PROPOSAL_FIELDS_INVALID");
  const action = requiredAction2(input.action);
  const semanticKey2 = requiredSemanticKey(input.semantic_key);
  const candidate2 = input.candidate_gene === null ? null : validateGeneDraft(input.candidate_gene);
  const targetGeneId = input.target_gene_id === null ? null : requiredUuid(input.target_gene_id, "TARGET_GENE_ID_INVALID");
  const relationships2 = validateRelationships(input.relationships);
  const evidenceRefs2 = validateStringArray(input.evidence_refs, "EVIDENCE_REFS_INVALID");
  const gitAnchor = input.git_anchor === null ? null : boundedString(input.git_anchor, 256, "GIT_ANCHOR_INVALID");
  const authority2 = validateAuthority(input.authority);
  const expectedHead = requiredHash4(input.expected_head, "EXPECTED_HEAD_INVALID");
  if (candidate2) {
    if (candidate2.semantic_key !== semanticKey2) throw new Error("PROPOSAL_SEMANTIC_KEY_MISMATCH");
    if (canonicalJson(candidate2.relationships) !== canonicalJson(relationships2)) {
      throw new Error("PROPOSAL_RELATIONSHIPS_MISMATCH");
    }
    if (canonicalJson(candidate2.evidence_refs) !== canonicalJson(evidenceRefs2)) {
      throw new Error("PROPOSAL_EVIDENCE_REFS_MISMATCH");
    }
    if (candidate2.git_anchor !== gitAnchor) throw new Error("PROPOSAL_GIT_ANCHOR_MISMATCH");
  }
  const normalized = {
    expected_head: expectedHead,
    action,
    semantic_key: semanticKey2,
    candidate_gene: candidate2,
    target_gene_id: targetGeneId,
    relationships: relationships2,
    evidence_refs: evidenceRefs2,
    git_anchor: gitAnchor,
    authority: authority2
  };
  assertPayloadBounds(normalized, {
    label: "mutation proposal",
    max_bytes: MAX_EVENT_PAYLOAD_BYTES,
    max_items: MAX_ARRAY_ITEMS
  });
  return normalized;
}
function validateDecisionInput(input) {
  assertPlainRecord(input, "DECISION_INPUT_INVALID");
  assertOnlyKeys2(input, [
    "authority",
    "decision",
    "expected_head",
    "proposal_hash",
    "proposal_id"
  ], "DECISION_FIELDS_INVALID");
  const decision = input.decision;
  if (!["accept", "reject", "supersede", "revoke", "erase"].includes(decision)) {
    throw new Error(`DECISION_INVALID:${String(decision)}`);
  }
  return {
    proposal_id: requiredUuid(input.proposal_id, "PROPOSAL_ID_INVALID"),
    proposal_hash: boundedString(input.proposal_hash, 256, "PROPOSAL_HASH_INVALID"),
    expected_head: requiredHash4(input.expected_head, "EXPECTED_HEAD_INVALID"),
    decision,
    authority: validateAuthority(input.authority)
  };
}
function validateGeneDraft(input) {
  assertPlainRecord(input, "GENE_DRAFT_INVALID");
  assertOnlyKeys2(input, GENE_KEYS, "GENE_FIELDS_INVALID");
  const kind = input.kind;
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error(`GENE_KIND_INVALID:${String(kind)}`);
  }
  const statement = boundedString(
    input.statement,
    MAX_GENE_STATEMENT_BYTES,
    "GENE_STATEMENT_TOO_LARGE"
  );
  const scope = validateScope(input.scope);
  const predicates = input.expression_predicates;
  assertPlainRecord(predicates, "EXPRESSION_PREDICATES_INVALID");
  assertOnlyKeys2(predicates, ["operations", "task_kinds"], "EXPRESSION_PREDICATE_FIELDS_INVALID");
  return {
    gene_id: requiredUuid(input.gene_id, "GENE_ID_INVALID"),
    semantic_key: requiredSemanticKey(input.semantic_key),
    kind,
    statement,
    scope,
    expression_predicates: {
      task_kinds: validateStringArray(predicates.task_kinds, "TASK_KINDS_INVALID"),
      operations: validateStringArray(predicates.operations, "OPERATIONS_INVALID")
    },
    regulates: validateStringArray(input.regulates, "REGULATES_INVALID"),
    relationships: validateRelationships(input.relationships),
    evidence_refs: validateStringArray(input.evidence_refs, "EVIDENCE_REFS_INVALID"),
    git_anchor: input.git_anchor === null ? null : boundedString(input.git_anchor, 256, "GIT_ANCHOR_INVALID")
  };
}
function validateScope(input) {
  assertPlainRecord(input, "GENE_SCOPE_INVALID");
  assertOnlyKeys2(input, ["modules", "paths"], "GENE_SCOPE_FIELDS_INVALID");
  return {
    paths: validateStringArray(input.paths, "GENE_SCOPE_PATHS_INVALID"),
    modules: validateStringArray(input.modules, "GENE_SCOPE_MODULES_INVALID")
  };
}
function validateRelationships(input) {
  if (!Array.isArray(input)) throw new Error("GENE_RELATIONSHIPS_INVALID");
  if (input.length > MAX_ARRAY_ITEMS) {
    throw new Error(`gene relationships exceeds ${MAX_ARRAY_ITEMS} array items.`);
  }
  return input.map((relationship) => {
    assertPlainRecord(relationship, "GENE_RELATIONSHIP_INVALID");
    assertOnlyKeys2(relationship, ["gene_id", "type"], "GENE_RELATIONSHIP_FIELDS_INVALID");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(
      relationship.type
    )) {
      throw new Error(`GENE_RELATIONSHIP_TYPE_INVALID:${String(relationship.type)}`);
    }
    return {
      gene_id: requiredUuid(relationship.gene_id, "GENE_RELATIONSHIP_ID_INVALID"),
      type: relationship.type
    };
  });
}
function validateAuthority(input) {
  assertPlainRecord(input, "AUTHORITY_INVALID");
  assertOnlyKeys2(input, AUTHORITY_KEYS, "AUTHORITY_FIELDS_INVALID");
  if (input.type !== "explicit_user" && input.type !== "project_policy") {
    throw new Error(`AUTHORITY_TYPE_INVALID:${String(input.type)}`);
  }
  return {
    type: input.type,
    actor_ref: boundedString(input.actor_ref, 256, "AUTHORITY_ACTOR_REF_INVALID"),
    confirmation_ref: boundedString(
      input.confirmation_ref,
      256,
      "AUTHORITY_CONFIRMATION_REF_INVALID"
    )
  };
}
function assertProposalTransition(input, state) {
  const target = input.target_gene_id === null ? null : state.genotype.genes.get(input.target_gene_id) ?? null;
  if (input.action === "introduce") {
    if (!input.candidate_gene || input.target_gene_id !== null) {
      throw new Error("PROPOSAL_STRUCTURE_INVALID:introduce");
    }
  } else if (input.action === "supersede") {
    if (!input.candidate_gene || !target || input.target_gene_id === null) {
      throw new Error("PROPOSAL_STRUCTURE_INVALID:supersede");
    }
    if (!input.candidate_gene.relationships.some((relationship) => relationship.gene_id === input.target_gene_id && relationship.type === "supersedes")) {
      throw new Error("SUPERSESSION_RELATIONSHIP_REQUIRED");
    }
  } else if (input.candidate_gene !== null || !target || input.target_gene_id === null) {
    throw new Error(`PROPOSAL_STRUCTURE_INVALID:${input.action}`);
  }
  if (target) {
    if (target.semantic_key !== input.semantic_key) {
      throw new Error(`PROPOSAL_SEMANTIC_KEY_MISMATCH:${target.gene_id}`);
    }
    if (target.status === "erased" || input.action !== "erase" && target.status === "revoked") {
      throw new Error(`GENE_TERMINAL:${target.gene_id}:${target.status}`);
    }
  }
  if (input.candidate_gene) {
    if (state.genotype.genes.has(input.candidate_gene.gene_id)) {
      throw new Error(`DUPLICATE_GENE:${input.candidate_gene.gene_id}`);
    }
    assertNoStructuralConflict(input.candidate_gene, state);
  }
}
function assertNoPendingProposal(state) {
  const pending = [...state.genotype.proposals.values()].filter(({ status }) => status === "proposed").sort((left, right) => left.proposal.proposal_id.localeCompare(right.proposal.proposal_id))[0];
  if (pending) throw new Error(`PENDING_PROPOSAL_EXISTS:${pending.proposal.proposal_id}`);
}
function assertNoStructuralConflict(candidate2, state) {
  for (const existing of state.genotype.genes.values()) {
    if (existing.status !== "active" || existing.semantic_key !== candidate2.semantic_key) continue;
    if (!scopesOverlap(existing.scope, candidate2.scope)) continue;
    if (!predicatesOverlap(existing, candidate2)) continue;
    if (canonicalGeneConstraint(existing) === canonicalGeneConstraint(candidate2)) continue;
    const related = candidate2.relationships.some((relation) => relation.gene_id === existing.gene_id && (relation.type === "compatible_with" || relation.type === "supersedes"));
    if (!related) throw new Error(`GENE_CONFLICT:${existing.gene_id}`);
  }
}
function scopesOverlap(left, right) {
  return dimensionOverlaps(left.paths, right.paths) && dimensionOverlaps(left.modules, right.modules);
}
function predicatesOverlap(left, right) {
  return dimensionOverlaps(
    left.expression_predicates.task_kinds,
    right.expression_predicates.task_kinds
  ) && dimensionOverlaps(
    left.expression_predicates.operations,
    right.expression_predicates.operations
  );
}
function dimensionOverlaps(left, right) {
  if (left.length === 0 || right.length === 0) return true;
  return left.some((value) => right.includes(value));
}
function canonicalGeneConstraint(gene) {
  return canonicalJson({
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates
  });
}
function requiredPendingProposal(state, proposalId) {
  const proposalState = state.genotype.proposals.get(proposalId);
  if (!proposalState) throw new Error(`PROPOSAL_NOT_FOUND:${proposalId}`);
  if (proposalState.status !== "proposed" || state.genotype.decided_proposal_ids.has(proposalId)) {
    throw new Error(`PROPOSAL_ALREADY_DECIDED:${proposalId}:${proposalState.status}`);
  }
  return proposalState;
}
function assertCanonicalProposal(proposal) {
  if (!proposal.authority) throw new Error(`LEGACY_PROPOSAL_INERT:${proposal.proposal_id}`);
  validateAuthority(proposal.authority);
  assertUuid(proposal.proposal_id, "PROPOSAL_ID_INVALID");
  const { proposal_hash: proposalHash, ...hashInput } = proposal;
  if (sha256Canonical(hashInput) !== proposalHash) {
    throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
  }
}
function requiredProposalEvent(events, proposalState) {
  const event = events.find((candidate2) => candidate2.event_type === "mutation_proposed" && candidate2.event_id === proposalState.proposal.created_event_id && candidate2.payload_hash === proposalState.payload_hashes[0]);
  if (!event) throw new Error(`PROPOSAL_EVENT_NOT_FOUND:${proposalState.proposal.proposal_id}`);
  return event;
}
function decisionPayload(input, proposalState, snapshot2) {
  const proposal = proposalState.proposal;
  const identity = {
    proposal_id: proposal.proposal_id,
    proposal_hash: proposal.proposal_hash
  };
  const authority2 = { ...input.authority };
  switch (input.decision) {
    case "accept":
    case "supersede":
      return (eventId) => {
        if (!proposal.candidate_gene) {
          throw new Error(`PROPOSAL_CANDIDATE_MISSING:${proposal.proposal_id}`);
        }
        const gene = acceptedGene2(
          proposal.candidate_gene,
          authority2,
          eventId,
          input.decision === "supersede" ? proposal.target_gene_id : null
        );
        return {
          ...identity,
          ...input.decision === "supersede" ? { target_gene_id: proposal.target_gene_id } : {},
          authority: authority2,
          gene
        };
      };
    case "reject":
      return { ...identity, authority: authority2 };
    case "revoke":
      return {
        ...identity,
        target_gene_id: proposal.target_gene_id,
        authority: authority2
      };
    case "erase":
      return erasurePayload(proposalState, snapshot2, authority2);
  }
}
function acceptedGene2(draft, authority2, eventId, parentGeneId) {
  return {
    gene_id: draft.gene_id,
    semantic_key: draft.semantic_key,
    kind: draft.kind,
    statement: draft.statement,
    scope: cloneScope2(draft.scope),
    expression_predicates: {
      task_kinds: [...draft.expression_predicates.task_kinds],
      operations: [...draft.expression_predicates.operations]
    },
    regulates: [...draft.regulates],
    authority: { ...authority2 },
    status: "active",
    lineage: {
      parent_gene_ids: parentGeneId ? [parentGeneId] : [],
      relationships: draft.relationships.map((relationship) => ({ ...relationship })),
      payload_hashes: []
    },
    evidence_refs: [...draft.evidence_refs],
    git_anchor: draft.git_anchor,
    created_event_id: eventId
  };
}
function erasurePayload(eraseProposal, snapshot2, authority2) {
  const proposal = eraseProposal.proposal;
  const geneId = proposal.target_gene_id;
  if (!geneId) throw new Error(`PROPOSAL_TARGET_MISSING:${proposal.proposal_id}`);
  const target = snapshot2.state.genotype.genes.get(geneId);
  if (!target) throw new Error(`GENE_NOT_FOUND:${geneId}`);
  const closure = collectGeneErasureClosure(
    snapshot2,
    geneId,
    proposal.semantic_key,
    proposal.proposal_id
  );
  if (closure.direct_payload_hashes.length === 0 && closure.decision_terminals.length === 0) {
    throw new Error(`ERASURE_LINEAGE_BOUNDS:0`);
  }
  const payload = {
    proposal_id: proposal.proposal_id,
    proposal_hash: proposal.proposal_hash,
    gene_id: geneId,
    semantic_key: proposal.semantic_key,
    erased_payload_hashes: closure.direct_payload_hashes,
    authority: authority2,
    tombstone: {
      prior_kind: target.kind,
      prior_scope: cloneScope2(target.scope),
      superseded_gene_ids: [...target.lineage.parent_gene_ids],
      decision_terminals: closure.decision_terminals
    }
  };
  assertPayloadBounds(payload, {
    label: "erasure tombstone",
    max_bytes: MAX_EVENT_PAYLOAD_BYTES,
    max_items: MAX_ARRAY_ITEMS
  });
  return payload;
}
function assertProposalErasabilityBudget(input, snapshot2) {
  const identity = proposalInputGeneIdentity(input);
  const closure = collectGeneErasureClosure(
    snapshot2,
    identity.gene_id,
    identity.semantic_key
  );
  assertErasabilityBudget(
    identity,
    closure,
    geneShapeForProposal(input, snapshot2.state),
    input.action === "erase" ? null : prospectiveTerminal(input)
  );
}
function assertDecisionErasabilityBudget(proposalState, decision, snapshot2) {
  if (decision === "erase") return;
  const identity = proposalGeneIdentity(proposalState.proposal);
  const closure = collectGeneErasureClosure(
    snapshot2,
    identity.gene_id,
    identity.semantic_key,
    proposalState.proposal.proposal_id
  );
  assertErasabilityBudget(
    identity,
    closure,
    geneShapeForStoredProposal(proposalState.proposal, snapshot2.state),
    prospectiveTerminal(proposalState.proposal)
  );
}
function collectGeneErasureClosure(snapshot2, geneId, semanticKey2, excludedProposalId) {
  const terminals = [];
  const terminalHashes = /* @__PURE__ */ new Set();
  for (const state of snapshot2.state.genotype.proposals.values()) {
    if (state.proposal.proposal_id === excludedProposalId) continue;
    if (!state.decision_event_id) continue;
    const decisionEvent = snapshot2.events.find(
      ({ event_id }) => event_id === state.decision_event_id
    );
    if (!decisionEvent) throw new Error(`DECISION_EVENT_NOT_FOUND:${state.decision_event_id}`);
    const binding = decisionEvent.decision_binding;
    const identity = proposalStateGeneIdentity(state.proposal, binding);
    if (identity.gene_id !== geneId || identity.semantic_key !== semanticKey2) continue;
    if (!binding) {
      throw new Error(`ERASURE_DECISION_BINDING_MISSING:${state.decision_event_id}`);
    }
    if (binding.gene_id === void 0 || binding.semantic_key === void 0) {
      throw new Error(`ERASURE_DECISION_BINDING_TARGET_MISSING:${state.decision_event_id}`);
    }
    if (binding.proposal_id !== state.proposal.proposal_id || binding.proposal_hash !== state.proposal.proposal_hash || binding.action !== state.proposal.action || binding.decision_event_id !== decisionEvent.event_id || binding.gene_id !== geneId || binding.semantic_key !== semanticKey2 || binding.outcome !== state.status) {
      throw new Error(`ERASURE_DECISION_BINDING_TARGET_MISMATCH:${state.decision_event_id}`);
    }
    const proposalEvent = requiredProposalEvent(snapshot2.events, state);
    terminals.push({
      proposal_id: state.proposal.proposal_id,
      proposal_hash: state.proposal.proposal_hash,
      action: state.proposal.action,
      outcome: binding.outcome,
      decision_event_id: decisionEvent.event_id,
      decision_payload_hash: decisionEvent.payload_hash,
      proposal_event_id: proposalEvent.event_id,
      proposal_payload_hash: proposalEvent.payload_hash,
      gene_id: geneId
    });
    terminalHashes.add(proposalEvent.payload_hash);
    terminalHashes.add(decisionEvent.payload_hash);
  }
  terminals.sort((left, right) => left.decision_event_id.localeCompare(right.decision_event_id));
  const target = snapshot2.state.genotype.genes.get(geneId);
  const directHashes = [...new Set(target?.lineage.payload_hashes ?? [])].filter((hash2) => !terminalHashes.has(hash2)).sort();
  if (directHashes.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_LINEAGE_BOUNDS:${directHashes.length}`);
  }
  if (terminals.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASABILITY_BUDGET_EXCEEDED:${geneId}:${terminals.length}`);
  }
  return {
    direct_payload_hashes: directHashes,
    decision_terminals: terminals
  };
}
function assertErasabilityBudget(identity, closure, shape, prospective) {
  const count = closure.decision_terminals.length + (prospective ? 1 : 0);
  if (count > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASABILITY_BUDGET_EXCEEDED:${identity.gene_id}:${count}`);
  }
  const preview = {
    proposal_id: "00000000-0000-4000-8000-000000000000",
    proposal_hash: "f".repeat(64),
    gene_id: identity.gene_id,
    semantic_key: identity.semantic_key,
    erased_payload_hashes: closure.direct_payload_hashes,
    authority: {
      type: "project_policy",
      actor_ref: "x".repeat(256),
      confirmation_ref: "x".repeat(256)
    },
    tombstone: {
      prior_kind: shape.kind,
      prior_scope: cloneScope2(shape.scope),
      superseded_gene_ids: [...shape.parent_gene_ids],
      decision_terminals: [
        ...closure.decision_terminals,
        ...prospective ? [prospective] : []
      ]
    }
  };
  try {
    assertPayloadBounds(preview, {
      label: "erasure tombstone",
      max_bytes: MAX_EVENT_PAYLOAD_BYTES,
      max_items: MAX_ARRAY_ITEMS
    });
  } catch (error2) {
    throw new Error(`ERASABILITY_PAYLOAD_BUDGET_EXCEEDED:${identity.gene_id}`, {
      cause: error2
    });
  }
}
function proposalInputGeneIdentity(input) {
  if (input.action === "introduce" || input.action === "supersede") {
    if (!input.candidate_gene) throw new Error(`PROPOSAL_STRUCTURE_INVALID:${input.action}`);
    return {
      gene_id: input.candidate_gene.gene_id,
      semantic_key: input.candidate_gene.semantic_key
    };
  }
  if (!input.target_gene_id) throw new Error(`PROPOSAL_STRUCTURE_INVALID:${input.action}`);
  return { gene_id: input.target_gene_id, semantic_key: input.semantic_key };
}
function proposalStateGeneIdentity(proposal, binding) {
  if ((proposal.action === "introduce" || proposal.action === "supersede") && proposal.candidate_gene === null) {
    if (binding?.gene_id !== void 0 && binding.semantic_key !== void 0) {
      return { gene_id: binding.gene_id, semantic_key: binding.semantic_key };
    }
    return { gene_id: "", semantic_key: proposal.semantic_key };
  }
  return proposalGeneIdentity(proposal);
}
function proposalGeneIdentity(proposal) {
  if (proposal.action === "introduce" || proposal.action === "supersede") {
    if (!proposal.candidate_gene) {
      throw new Error(`PROPOSAL_CANDIDATE_MISSING:${proposal.proposal_id}`);
    }
    return {
      gene_id: proposal.candidate_gene.gene_id,
      semantic_key: proposal.candidate_gene.semantic_key
    };
  }
  if (!proposal.target_gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISSING:${proposal.proposal_id}`);
  }
  return { gene_id: proposal.target_gene_id, semantic_key: proposal.semantic_key };
}
function geneShapeForProposal(input, state) {
  const identity = proposalInputGeneIdentity(input);
  const target = state.genotype.genes.get(identity.gene_id);
  if (target) {
    return {
      kind: target.kind,
      scope: target.scope,
      parent_gene_ids: [...target.lineage.parent_gene_ids]
    };
  }
  if (input.candidate_gene) {
    return {
      kind: input.candidate_gene.kind,
      scope: input.candidate_gene.scope,
      parent_gene_ids: input.action === "supersede" && input.target_gene_id ? [input.target_gene_id] : []
    };
  }
  throw new Error(`GENE_NOT_FOUND:${identity.gene_id}`);
}
function geneShapeForStoredProposal(proposal, state) {
  const identity = proposalGeneIdentity(proposal);
  const target = state.genotype.genes.get(identity.gene_id);
  if (target) {
    return {
      kind: target.kind,
      scope: target.scope,
      parent_gene_ids: [...target.lineage.parent_gene_ids]
    };
  }
  if (proposal.candidate_gene) {
    return {
      kind: proposal.candidate_gene.kind,
      scope: proposal.candidate_gene.scope,
      parent_gene_ids: proposal.action === "supersede" && proposal.target_gene_id ? [proposal.target_gene_id] : []
    };
  }
  throw new Error(`GENE_NOT_FOUND:${identity.gene_id}`);
}
function prospectiveTerminal(proposal) {
  const proposalId = "proposal_id" in proposal ? proposal.proposal_id : "00000000-0000-4000-8000-000000000000";
  const proposalHash = "proposal_hash" in proposal ? proposal.proposal_hash : "a".repeat(64);
  return {
    proposal_id: proposalId,
    proposal_hash: proposalHash,
    action: proposal.action,
    outcome: "rejected",
    decision_event_id: "00000000-0000-4000-8000-000000000001",
    decision_payload_hash: "b".repeat(64),
    proposal_event_id: "00000000-0000-4000-8000-000000000002",
    proposal_payload_hash: "c".repeat(64),
    gene_id: "00000000-0000-4000-8000-000000000003"
  };
}
function affectedGeneIds(proposal, decision) {
  if (decision === "reject") return [];
  if (decision === "accept") return proposal.candidate_gene ? [proposal.candidate_gene.gene_id] : [];
  if (decision === "supersede") {
    return [
      ...proposal.target_gene_id ? [proposal.target_gene_id] : [],
      ...proposal.candidate_gene ? [proposal.candidate_gene.gene_id] : []
    ];
  }
  return proposal.target_gene_id ? [proposal.target_gene_id] : [];
}
function cloneScope2(scope) {
  return { paths: [...scope.paths], modules: [...scope.modules] };
}
function requiredCreatedProposal(proposal) {
  if (!proposal) throw new Error("PROPOSAL_NOT_CREATED");
  return proposal;
}
function requiredAction2(value) {
  if (!["introduce", "supersede", "revoke", "erase"].includes(value)) {
    throw new Error(`PROPOSAL_ACTION_INVALID:${String(value)}`);
  }
  return value;
}
function requiredSemanticKey(value) {
  const key = boundedString(value, MAX_SEMANTIC_KEY_BYTES, "SEMANTIC_KEY_INVALID");
  if (!SEMANTIC_KEY_PATTERN.test(key)) throw new Error(`SEMANTIC_KEY_INVALID:${key}`);
  return key;
}
function validateStringArray(value, code) {
  if (!Array.isArray(value)) throw new Error(code);
  if (value.length > MAX_ARRAY_ITEMS) {
    throw new Error(`${code}:exceeds ${MAX_ARRAY_ITEMS} array items`);
  }
  return value.map((item) => boundedString(item, 512, code));
}
function boundedString(value, maxBytes, code) {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  if (Buffer.byteLength(value, "utf8") > maxBytes) throw new Error(code);
  return value;
}
function requiredUuid(value, code) {
  const text = boundedString(value, 64, code);
  assertUuid(text, code);
  return text;
}
function assertUuid(value, code) {
  if (!UUID_PATTERN2.test(value)) throw new Error(`${code}:${value}`);
}
function requiredHash4(value, code) {
  const text = boundedString(value, 64, code);
  if (!HASH_PATTERN6.test(text)) throw new Error(code);
  return text;
}
function assertPlainRecord(value, code) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new Error(code);
  }
}
function assertOnlyKeys2(value, allowed, code) {
  const allowedKeys = new Set(allowed);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) throw new Error(code);
}

// src/tools/toolCatalog.ts
import { resolve as resolve7 } from "node:path";
var HASH_PATTERN7 = /^[0-9a-f]{64}$/;
var UUID_PATTERN3 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var nonemptyStringSchema = { type: "string", minLength: 1 };
var projectRoot = { ...nonemptyStringSchema, maxLength: 4096 };
var boundedString2 = { ...nonemptyStringSchema, maxLength: 512 };
var semanticKey = {
  ...nonemptyStringSchema,
  maxLength: 128,
  pattern: "^[a-z0-9][a-z0-9._-]*$"
};
var hash = { type: "string", pattern: "^[0-9a-f]{64}$" };
var uuid2 = {
  type: "string",
  pattern: "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
};
var nullableBoundedString = {
  anyOf: [{ ...nonemptyStringSchema, maxLength: 256 }, { type: "null" }]
};
var boundedStringArray = {
  type: "array",
  maxItems: 64,
  items: boundedString2
};
var authoritySchema = strictObject(
  ["type", "actor_ref", "confirmation_ref"],
  {
    type: { type: "string", enum: ["explicit_user", "project_policy"] },
    actor_ref: boundedString2,
    confirmation_ref: boundedString2
  }
);
var relationshipSchema = strictObject(
  ["gene_id", "type"],
  {
    gene_id: uuid2,
    type: {
      type: "string",
      enum: ["extends", "compatible_with", "conflicts_with", "supersedes"]
    }
  }
);
var relationshipArray = {
  type: "array",
  maxItems: 64,
  items: relationshipSchema
};
var geneScopeSchema = strictObject(
  ["paths", "modules"],
  { paths: boundedStringArray, modules: boundedStringArray }
);
var expressionPredicatesSchema = strictObject(
  ["task_kinds", "operations"],
  { task_kinds: boundedStringArray, operations: boundedStringArray }
);
var geneDraftSchema = strictObject(
  [
    "gene_id",
    "semantic_key",
    "kind",
    "statement",
    "scope",
    "expression_predicates",
    "regulates",
    "relationships",
    "evidence_refs",
    "git_anchor"
  ],
  {
    gene_id: uuid2,
    semantic_key: semanticKey,
    kind: {
      type: "string",
      enum: ["hard_constraint", "contract", "decision", "invariant", "preference"]
    },
    statement: boundedString2,
    scope: geneScopeSchema,
    expression_predicates: expressionPredicatesSchema,
    regulates: boundedStringArray,
    relationships: relationshipArray,
    evidence_refs: boundedStringArray,
    git_anchor: nullableBoundedString
  }
);
var taskContextSchema = strictObject(
  ["task_kind", "operations", "paths", "modules", "regulates"],
  {
    task_kind: boundedString2,
    operations: boundedStringArray,
    paths: boundedStringArray,
    modules: boundedStringArray,
    regulates: boundedStringArray
  }
);
var evidenceRefSchema = strictObject(
  ["evidence_id", "kind", "summary", "paths", "sha256", "git_anchor"],
  {
    evidence_id: boundedString2,
    kind: {
      type: "string",
      enum: ["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"]
    },
    summary: { ...nonemptyStringSchema, maxLength: 1024 },
    paths: boundedStringArray,
    sha256: { anyOf: [hash, { type: "null" }] },
    git_anchor: nullableBoundedString
  }
);
var expressGenesSchema = strictObject(
  ["project_root", "git_head", "task_context"],
  {
    project_root: projectRoot,
    git_head: nullableBoundedString,
    task_context: taskContextSchema
  }
);
var observeProjectSchema = strictObject(
  ["project_root", "mode"],
  {
    project_root: projectRoot,
    mode: { type: "string", enum: ["initialize", "milestone", "post_task", "recover"] },
    continuous_inheritance: { type: "boolean" },
    max_files: { type: "integer", minimum: 1, maximum: 1e4 },
    max_depth: { type: "integer", minimum: 0, maximum: 16 },
    host_evidence: { type: "array", maxItems: 64, items: evidenceRefSchema },
    legacy_roots: boundedStringArray,
    git_anchor: nullableBoundedString
  }
);
var proposeMutationSchema = strictObject(
  [
    "project_root",
    "expected_head",
    "action",
    "semantic_key",
    "candidate_gene",
    "target_gene_id",
    "relationships",
    "evidence_refs",
    "git_anchor",
    "authority"
  ],
  {
    project_root: projectRoot,
    expected_head: hash,
    action: { type: "string", enum: ["introduce", "supersede", "revoke", "erase"] },
    semantic_key: semanticKey,
    candidate_gene: { anyOf: [geneDraftSchema, { type: "null" }] },
    target_gene_id: { anyOf: [uuid2, { type: "null" }] },
    relationships: relationshipArray,
    evidence_refs: boundedStringArray,
    git_anchor: nullableBoundedString,
    authority: authoritySchema
  }
);
var decideMutationSchema = strictObject(
  ["project_root", "proposal_id", "proposal_hash", "expected_head", "decision", "authority"],
  {
    project_root: projectRoot,
    proposal_id: uuid2,
    proposal_hash: hash,
    expected_head: hash,
    decision: { type: "string", enum: ["accept", "reject", "supersede", "revoke", "erase"] },
    authority: authoritySchema
  }
);
var toolDefinitions = [
  {
    name: "codedna_express_genes",
    description: "Read only the relevant confirmed project genes for one structured task context.",
    inputSchema: expressGenesSchema
  },
  {
    name: "codedna_observe_project",
    description: "Explicitly record bounded project phenotype evidence and return inert mutation candidates.",
    inputSchema: observeProjectSchema
  },
  {
    name: "codedna_propose_mutation",
    description: "Create an immutable project-gene mutation proposal without activating it.",
    inputSchema: proposeMutationSchema
  },
  {
    name: "codedna_decide_mutation",
    description: "Accept, reject, supersede, revoke, or erase one exact pending mutation proposal.",
    inputSchema: decideMutationSchema
  }
];
async function initializedLedger(projectRoot2, deps) {
  const marker = await readProjectMarker(projectRoot2);
  if (!marker) throw new Error("PROJECT_NOT_INITIALIZED");
  return {
    project_id: marker.project_id,
    ledger: new LedgerStore({
      project_storage_root: projectStorageRoot(requiredDataRoot(deps), marker.project_id),
      project_id: marker.project_id
    })
  };
}
function requiredDataRoot(deps) {
  if (typeof deps.data_root !== "string" || deps.data_root.length === 0) {
    throw new Error("CODEDNA_DATA_ROOT_INVALID");
  }
  return resolve7(deps.data_root);
}
function strictRecord(value, allowedKeys, requiredKeys, code) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(code);
  const record3 = value;
  if (Object.keys(record3).some((key) => !allowedKeys.includes(key))) {
    throw new Error(`${code}:UNKNOWN_FIELD`);
  }
  const missing = requiredKeys.find((key) => !(key in record3));
  if (missing) throw new Error(`${code}:MISSING_${missing.toUpperCase()}`);
  return record3;
}
function nonemptyString(value, code, maxBytes = 512) {
  if (typeof value !== "string" || value.length === 0 || Buffer.byteLength(value, "utf8") > maxBytes || /[\0]/.test(value)) {
    throw new Error(code);
  }
  return value;
}
function nullableString3(value, code, maxBytes = 512) {
  return value === null ? null : nonemptyString(value, code, maxBytes);
}
function hashString(value, code) {
  const hash2 = nonemptyString(value, code, 64);
  if (!HASH_PATTERN7.test(hash2)) throw new Error(code);
  return hash2;
}
function uuidString(value, code) {
  const id = nonemptyString(value, code, 64);
  if (!UUID_PATTERN3.test(id)) throw new Error(code);
  return id;
}
function stringArray3(value, code) {
  if (!Array.isArray(value) || value.length > 64) throw new Error(code);
  return value.map((item) => nonemptyString(item, code));
}
function authority(value) {
  const record3 = strictRecord(
    value,
    ["type", "actor_ref", "confirmation_ref"],
    ["type", "actor_ref", "confirmation_ref"],
    "AUTHORITY_INVALID"
  );
  const type = nonemptyString(record3.type, "AUTHORITY_TYPE_INVALID");
  if (type !== "explicit_user" && type !== "project_policy") {
    throw new Error("AUTHORITY_TYPE_INVALID");
  }
  return {
    type,
    actor_ref: nonemptyString(record3.actor_ref, "AUTHORITY_ACTOR_INVALID"),
    confirmation_ref: nonemptyString(record3.confirmation_ref, "AUTHORITY_CONFIRMATION_INVALID")
  };
}
function relationships(value) {
  if (!Array.isArray(value) || value.length > 64) throw new Error("RELATIONSHIPS_INVALID");
  return value.map((item) => {
    const record3 = strictRecord(
      item,
      ["gene_id", "type"],
      ["gene_id", "type"],
      "RELATIONSHIP_INVALID"
    );
    const type = nonemptyString(record3.type, "RELATIONSHIP_TYPE_INVALID");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
      throw new Error("RELATIONSHIP_TYPE_INVALID");
    }
    return {
      gene_id: uuidString(record3.gene_id, "RELATIONSHIP_GENE_ID_INVALID"),
      type
    };
  });
}
function geneDraft(value) {
  const record3 = strictRecord(value, [
    "gene_id",
    "semantic_key",
    "kind",
    "statement",
    "scope",
    "expression_predicates",
    "regulates",
    "relationships",
    "evidence_refs",
    "git_anchor"
  ], [
    "gene_id",
    "semantic_key",
    "kind",
    "statement",
    "scope",
    "expression_predicates",
    "regulates",
    "relationships",
    "evidence_refs",
    "git_anchor"
  ], "CANDIDATE_GENE_INVALID");
  const kind = nonemptyString(record3.kind, "GENE_KIND_INVALID");
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error("GENE_KIND_INVALID");
  }
  const scope = strictRecord(record3.scope, ["paths", "modules"], ["paths", "modules"], "GENE_SCOPE_INVALID");
  const predicates = strictRecord(
    record3.expression_predicates,
    ["task_kinds", "operations"],
    ["task_kinds", "operations"],
    "GENE_PREDICATES_INVALID"
  );
  return {
    gene_id: uuidString(record3.gene_id, "GENE_ID_INVALID"),
    semantic_key: nonemptyString(record3.semantic_key, "SEMANTIC_KEY_INVALID", 128),
    kind,
    statement: nonemptyString(record3.statement, "GENE_STATEMENT_INVALID", 512),
    scope: {
      paths: stringArray3(scope.paths, "GENE_SCOPE_PATHS_INVALID"),
      modules: stringArray3(scope.modules, "GENE_SCOPE_MODULES_INVALID")
    },
    expression_predicates: {
      task_kinds: stringArray3(predicates.task_kinds, "GENE_TASK_KINDS_INVALID"),
      operations: stringArray3(predicates.operations, "GENE_OPERATIONS_INVALID")
    },
    regulates: stringArray3(record3.regulates, "GENE_REGULATES_INVALID"),
    relationships: relationships(record3.relationships),
    evidence_refs: stringArray3(record3.evidence_refs, "GENE_EVIDENCE_REFS_INVALID"),
    git_anchor: nullableString3(record3.git_anchor, "GENE_GIT_ANCHOR_INVALID")
  };
}
function taskContext(value) {
  const record3 = strictRecord(
    value,
    ["task_kind", "operations", "paths", "modules", "regulates"],
    ["task_kind", "operations", "paths", "modules", "regulates"],
    "TASK_CONTEXT_INVALID"
  );
  return {
    task_kind: nonemptyString(record3.task_kind, "TASK_KIND_INVALID"),
    operations: stringArray3(record3.operations, "TASK_OPERATIONS_INVALID"),
    paths: stringArray3(record3.paths, "TASK_PATHS_INVALID"),
    modules: stringArray3(record3.modules, "TASK_MODULES_INVALID"),
    regulates: stringArray3(record3.regulates, "TASK_REGULATES_INVALID")
  };
}
function evidenceRefs(value) {
  if (!Array.isArray(value) || value.length > 64) throw new Error("HOST_EVIDENCE_INVALID");
  return value.map((item) => {
    const record3 = strictRecord(item, [
      "evidence_id",
      "kind",
      "summary",
      "paths",
      "sha256",
      "git_anchor"
    ], [
      "evidence_id",
      "kind",
      "summary",
      "paths",
      "sha256",
      "git_anchor"
    ], "HOST_EVIDENCE_INVALID");
    const kind = nonemptyString(record3.kind, "HOST_EVIDENCE_KIND_INVALID");
    if (!["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"].includes(kind)) {
      throw new Error("HOST_EVIDENCE_KIND_INVALID");
    }
    return {
      evidence_id: nonemptyString(record3.evidence_id, "HOST_EVIDENCE_ID_INVALID"),
      kind,
      summary: nonemptyString(record3.summary, "HOST_EVIDENCE_SUMMARY_INVALID", 1024),
      paths: stringArray3(record3.paths, "HOST_EVIDENCE_PATHS_INVALID"),
      sha256: record3.sha256 === null ? null : hashString(record3.sha256, "HOST_EVIDENCE_HASH_INVALID"),
      git_anchor: nullableString3(record3.git_anchor, "HOST_EVIDENCE_GIT_ANCHOR_INVALID")
    };
  });
}
function strictObject(required2, properties) {
  return {
    type: "object",
    additionalProperties: false,
    required: required2,
    properties
  };
}

// src/tools/decideMutation.ts
async function decideMutation(value, deps) {
  const input = strictRecord(value, [
    "project_root",
    "proposal_id",
    "proposal_hash",
    "expected_head",
    "decision",
    "authority"
  ], [
    "project_root",
    "proposal_id",
    "proposal_hash",
    "expected_head",
    "decision",
    "authority"
  ], "DECIDE_INPUT_INVALID");
  const decision = nonemptyString(input.decision, "DECISION_INVALID");
  if (!["accept", "reject", "supersede", "revoke", "erase"].includes(decision)) {
    throw new Error("DECISION_INVALID");
  }
  const projectRoot2 = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4096);
  const exactDecision = {
    proposal_id: uuidString(input.proposal_id, "PROPOSAL_ID_INVALID"),
    proposal_hash: hashString(input.proposal_hash, "PROPOSAL_HASH_INVALID"),
    expected_head: hashString(input.expected_head, "EXPECTED_HEAD_INVALID"),
    decision,
    authority: authority(input.authority)
  };
  const initialized = await initializedLedger(
    projectRoot2,
    deps
  );
  return new MutationService({
    ledger: initialized.ledger,
    project_id: initialized.project_id
  }).decide(exactDecision);
}

// src/kernel/gitLineage.ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
var GIT_OBJECT_PATTERN = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
var MAX_REF_BYTES = 256;
var GitLineage = class {
  constructor(run_git = runGit) {
    this.run_git = run_git;
  }
  run_git;
  async resolveHead(projectRoot2) {
    const root = requiredProjectRoot(projectRoot2);
    try {
      const result2 = await this.run_git(root, ["rev-parse", "--verify", "HEAD"]);
      const head = result2.stdout.trim().toLowerCase();
      if (!GIT_OBJECT_PATTERN.test(head)) throw new Error("GIT_HEAD_INVALID");
      return head;
    } catch (error2) {
      if (isNoRepository(error2)) return null;
      throw new Error("GIT_HEAD_UNAVAILABLE", { cause: error2 });
    }
  }
  async isAncestor(projectRoot2, anchor, head) {
    const root = requiredProjectRoot(projectRoot2);
    const safeAnchor = requiredRef(anchor, "GIT_ANCHOR_INVALID");
    const safeHead = requiredRef(head, "GIT_HEAD_INVALID");
    try {
      await this.run_git(root, ["merge-base", "--is-ancestor", safeAnchor, safeHead]);
      return true;
    } catch (error2) {
      if (exitCode(error2) === 1) return false;
      throw new Error("GIT_ANCESTRY_UNAVAILABLE", { cause: error2 });
    }
  }
};
async function runGit(cwd, args) {
  const result2 = await execFileAsync("git", [...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, LANG: "C", LC_ALL: "C" },
    maxBuffer: 64 * 1024,
    timeout: 2e3,
    windowsHide: true
  });
  return { stdout: result2.stdout, stderr: result2.stderr };
}
function requiredProjectRoot(value) {
  if (typeof value !== "string" || value.length === 0) throw new Error("PROJECT_ROOT_INVALID");
  return value;
}
function requiredRef(value, code) {
  if (typeof value !== "string" || value.length === 0 || Buffer.byteLength(value, "utf8") > MAX_REF_BYTES || /[\0\r\n]/.test(value)) {
    throw new Error(code);
  }
  return value;
}
function isNoRepository(error2) {
  if (exitCode(error2) !== 128) return false;
  const stderr = errorText(error2, "stderr").toLowerCase();
  return stderr.includes("not a git repository") || stderr.includes("unknown revision") || stderr.includes("needed a single revision") || stderr.includes("ambiguous argument 'head'");
}
function exitCode(error2) {
  if (!error2 || typeof error2 !== "object" || !("code" in error2)) return null;
  return typeof error2.code === "number" ? error2.code : null;
}
function errorText(error2, field) {
  if (!error2 || typeof error2 !== "object" || !(field in error2)) return "";
  const value = error2[field];
  return typeof value === "string" ? value : "";
}

// src/kernel/expression.ts
var MAX_EXPRESSION_BYTES = 6144;
var MAX_SELECTED_PAYLOADS = 12;
var MAX_CONTEXT_ITEMS = 64;
var MAX_CONTEXT_TEXT_BYTES = 256;
var SEMANTIC_KEY_PATTERN2 = /^[a-z0-9][a-z0-9._-]*$/;
var HASH_PATTERN8 = /^[0-9a-f]{64}$/;
var KIND_PRIORITY = {
  hard_constraint: 0,
  contract: 1,
  invariant: 2,
  decision: 3,
  preference: 4
};
var ExpressionEngine = class {
  data_root;
  git_lineage;
  constructor(options) {
    if (typeof options.data_root !== "string" || options.data_root.length === 0) {
      throw new Error("EXPRESSION_DATA_ROOT_INVALID");
    }
    this.data_root = options.data_root;
    this.git_lineage = options.git_lineage ?? new GitLineage();
  }
  async express(rawInput) {
    const input = validateInput(rawInput);
    let marker;
    try {
      marker = await readProjectMarker(input.project_root);
    } catch {
      return degraded(null, null, "project_marker_unreadable");
    }
    if (!marker) return needsObservation();
    const storageRoot = projectStorageRoot(this.data_root, marker.project_id);
    const ledger = new LedgerStore({
      project_storage_root: storageRoot,
      project_id: marker.project_id
    });
    let head;
    try {
      head = await ledger.readHead();
    } catch {
      return degraded(marker.project_id, null, "ledger_head_unreadable");
    }
    if (!head) return needsObservation(marker.project_id);
    let indexResult;
    try {
      indexResult = await readExpressionIndex(
        { project_storage_root: storageRoot },
        head.event_hash
      );
    } catch {
      return degraded(marker.project_id, head.event_hash, "expression_index_unreadable");
    }
    if (indexResult.status !== "ok" || !indexResult.index) {
      return degraded(
        marker.project_id,
        head.event_hash,
        `expression_index_${indexResult.status}`
      );
    }
    if (indexResult.index.project_id !== marker.project_id) {
      return degraded(marker.project_id, head.event_hash, "expression_index_project_mismatch");
    }
    if (!validIndexIdentifiers(indexResult.index.genes)) {
      return degraded(marker.project_id, head.event_hash, "expression_index_invalid");
    }
    let realGitHead;
    try {
      realGitHead = await this.git_lineage.resolveHead(input.project_root);
    } catch {
      return degraded(marker.project_id, head.event_hash, "git_lineage_unavailable");
    }
    if (input.git_head !== null && input.git_head !== realGitHead) {
      return degraded(marker.project_id, head.event_hash, "git_head_mismatch");
    }
    const diagnostics = [];
    if (realGitHead === null) diagnostics.push("lineage_degraded");
    const contextMatches = indexResult.index.genes.filter((record3) => record3.status === "active").map((record3) => matchStructuredContext(record3, input.task_context)).filter((value) => value !== null);
    const applicable = [];
    const ancestryByAnchor = /* @__PURE__ */ new Map();
    for (const matched of contextMatches) {
      if (matched.record.git_anchor === null) {
        applicable.push({ ...matched, reasons: [...matched.reasons, "project_lineage"] });
        continue;
      }
      if (realGitHead === null) continue;
      let isAncestor = ancestryByAnchor.get(matched.record.git_anchor);
      if (isAncestor === void 0) {
        try {
          isAncestor = await this.git_lineage.isAncestor(
            input.project_root,
            matched.record.git_anchor,
            realGitHead
          );
        } catch {
          return degraded(marker.project_id, head.event_hash, "git_lineage_unavailable");
        }
        ancestryByAnchor.set(matched.record.git_anchor, isAncestor);
      }
      if (isAncestor) {
        applicable.push({ ...matched, reasons: [...matched.reasons, "git_ancestor"] });
      }
    }
    if (applicable.length === 0) {
      return result("pass_through", null, marker.project_id, head.event_hash, [], [], diagnostics);
    }
    applicable.sort((left, right) => compareGenes(left.record, right.record));
    const conflicts = structuralConflicts(applicable.map(({ record: record3 }) => record3));
    if (conflicts.length > 0) {
      return boundedConflictResult(
        marker.project_id,
        head.event_hash,
        "structural_conflict",
        conflicts,
        diagnostics
      );
    }
    const hardConstraints = applicable.map(({ record: record3 }) => record3).filter(({ kind }) => kind === "hard_constraint");
    if (hardConstraints.length > MAX_SELECTED_PAYLOADS) {
      return hardConstraintOverflow(marker.project_id, head.event_hash, hardConstraints, diagnostics);
    }
    const groups = coalescedGroups(applicable);
    const expressed = [];
    let loadedPayloads = 0;
    for (const group of groups) {
      if (loadedPayloads + group.length > MAX_SELECTED_PAYLOADS) {
        appendUnique2(diagnostics, "expression_truncated");
        break;
      }
      const loaded = [];
      try {
        for (const matched of group) {
          const envelope = await ledger.readPayload(matched.record.payload_hash);
          loaded.push({
            gene: selectedGene(envelope.value, matched.record),
            matched
          });
          loadedPayloads += 1;
        }
      } catch {
        return degraded(marker.project_id, head.event_hash, "expression_payload_invalid");
      }
      const projected = projectGene(loaded);
      const tentative = result(
        "expressed",
        null,
        marker.project_id,
        head.event_hash,
        [...expressed, projected],
        [],
        diagnostics
      );
      if (serializedBytes(tentative) > MAX_EXPRESSION_BYTES) {
        if (projected.kind === "hard_constraint") {
          return hardConstraintOverflow(
            marker.project_id,
            head.event_hash,
            hardConstraints,
            diagnostics
          );
        }
        appendUnique2(diagnostics, "expression_truncated");
        break;
      }
      expressed.push(projected);
    }
    return boundedExpressionResult(
      expressed.length > 0 ? "expressed" : "pass_through",
      marker.project_id,
      head.event_hash,
      expressed,
      diagnostics,
      hardConstraints
    );
  }
};
function matchStructuredContext(record3, context) {
  const reasons = ["status_active"];
  if (record3.scope.paths.length > 0) {
    if (!context.paths.some((path) => record3.scope.paths.some((pattern) => matchesPath(path, pattern)))) {
      return null;
    }
    reasons.push("path_match");
  }
  if (record3.scope.modules.length > 0) {
    if (!intersects(record3.scope.modules, context.modules)) return null;
    reasons.push("module_match");
  }
  if (record3.expression_predicates.task_kinds.length > 0) {
    if (!record3.expression_predicates.task_kinds.includes(context.task_kind)) return null;
    reasons.push("task_kind_match");
  }
  if (record3.expression_predicates.operations.length > 0) {
    if (!intersects(record3.expression_predicates.operations, context.operations)) return null;
    reasons.push("operation_match");
  }
  if (record3.regulates.length > 0) {
    if (!intersects(record3.regulates, context.regulates)) return null;
    reasons.push("regulates_match");
  }
  return { record: record3, reasons };
}
function structuralConflicts(records) {
  const bySemanticKey = /* @__PURE__ */ new Map();
  for (const record3 of records) {
    const values = bySemanticKey.get(record3.semantic_key) ?? [];
    values.push(record3);
    bySemanticKey.set(record3.semantic_key, values);
  }
  const conflicts = [];
  for (const [semanticKey2, values] of [...bySemanticKey].sort(([left], [right]) => compareText2(left, right))) {
    const distinctHashes = new Set(values.map(({ constraint_hash }) => constraint_hash));
    if (distinctHashes.size < 2 || allDifferentConstraintsRelated(values)) continue;
    const ids = values.map(({ gene_id }) => gene_id).sort(compareText2);
    conflicts.push({
      semantic_key: semanticKey2,
      gene_ids: ids.slice(0, MAX_SELECTED_PAYLOADS),
      total: ids.length,
      ids_sha256: sha256Canonical(ids)
    });
  }
  return conflicts;
}
function allDifferentConstraintsRelated(records) {
  for (let left = 0; left < records.length; left += 1) {
    for (let right = left + 1; right < records.length; right += 1) {
      if (records[left].kind !== records[right].kind) continue;
      if (records[left].constraint_hash === records[right].constraint_hash) continue;
      if (!hasAcceptedRelationship(records[left], records[right])) return false;
    }
  }
  return true;
}
function hasAcceptedRelationship(left, right) {
  return relationshipAllows(left.relationships, right.gene_id) || relationshipAllows(right.relationships, left.gene_id);
}
function relationshipAllows(relationships2, geneId) {
  return relationships2.some((relationship) => relationship.gene_id === geneId && (relationship.type === "compatible_with" || relationship.type === "supersedes"));
}
function coalescedGroups(records) {
  const groups = /* @__PURE__ */ new Map();
  for (const matched of records) {
    const key = `${matched.record.semantic_key}\0${matched.record.constraint_hash}`;
    const group = groups.get(key) ?? [];
    group.push(matched);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => [...group].sort((left, right) => compareGenes(left.record, right.record)));
}
function projectGene(loaded) {
  const primary = loaded[0];
  const coalesced = loaded.length > 1;
  return {
    gene_id: primary.gene.gene_id,
    semantic_key: primary.gene.semantic_key,
    kind: primary.gene.kind,
    statement: primary.gene.statement,
    match_reasons: uniqueSorted(loaded.flatMap(({ matched }) => matched.reasons)),
    authority: { ...primary.gene.authority },
    lineage: {
      parent_gene_ids: uniqueSorted(loaded.flatMap(({ gene }) => gene.lineage.parent_gene_ids)),
      relationships: uniqueRelationships(loaded.flatMap(({ gene }) => gene.lineage.relationships)),
      payload_hashes: uniqueSorted(loaded.flatMap(({ gene }) => gene.lineage.payload_hashes))
    },
    evidence_refs: uniqueSorted(loaded.flatMap(({ gene }) => gene.evidence_refs)),
    git_anchor: primary.gene.git_anchor,
    conflict_state: coalesced ? "coalesced" : "clear"
  };
}
function selectedGene(value, index) {
  const payload = record2(value, "payload");
  const raw = record2(payload.gene ?? payload, "gene");
  const scope = parseScope(raw.scope);
  const predicates = record2(raw.expression_predicates, "expression predicates");
  const expressionPredicates = {
    task_kinds: stringArray4(predicates.task_kinds, "task kinds"),
    operations: stringArray4(predicates.operations, "operations")
  };
  const lineage = record2(raw.lineage, "lineage");
  const relationships2 = relationshipArray2(lineage.relationships);
  const authority2 = parseAuthority2(raw.authority);
  const kind = requiredKind(raw.kind);
  const status = requiredString4(raw.status, "status");
  const gitAnchor = nullableString4(raw.git_anchor, "git anchor");
  const gene = {
    gene_id: requiredString4(raw.gene_id, "gene_id"),
    semantic_key: requiredString4(raw.semantic_key, "semantic_key"),
    kind,
    statement: requiredString4(raw.statement, "statement"),
    scope,
    expression_predicates: expressionPredicates,
    regulates: stringArray4(raw.regulates, "regulates"),
    authority: authority2,
    status,
    lineage: {
      parent_gene_ids: stringArray4(lineage.parent_gene_ids, "parent gene ids"),
      relationships: relationships2,
      payload_hashes: uniqueSorted([
        ...stringArray4(lineage.payload_hashes, "lineage payload hashes"),
        index.payload_hash
      ])
    },
    evidence_refs: stringArray4(raw.evidence_refs, "evidence refs"),
    git_anchor: gitAnchor,
    created_event_id: requiredString4(raw.created_event_id, "created event id")
  };
  const constraintHash = sha256Canonical({
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates
  });
  if (gene.gene_id !== index.gene_id || gene.semantic_key !== index.semantic_key || gene.kind !== index.kind || gene.status !== index.status || gene.git_anchor !== index.git_anchor || constraintHash !== index.constraint_hash || sha256Canonical(gene.scope) !== sha256Canonical(index.scope) || sha256Canonical(gene.expression_predicates) !== sha256Canonical(index.expression_predicates) || sha256Canonical(gene.regulates) !== sha256Canonical(index.regulates) || sha256Canonical(gene.lineage.relationships) !== sha256Canonical(index.relationships)) {
    throw new Error("EXPRESSION_PAYLOAD_INDEX_MISMATCH");
  }
  return gene;
}
function hardConstraintOverflow(projectId, head, records, diagnostics) {
  const ids = records.map(({ gene_id }) => gene_id).sort(compareText2);
  return boundedConflictResult(projectId, head, "hard_constraint_overflow", [{
    semantic_key: "hard_constraint",
    gene_ids: ids.slice(0, MAX_SELECTED_PAYLOADS),
    total: ids.length,
    ids_sha256: sha256Canonical(ids)
  }], diagnostics);
}
function boundedConflictResult(projectId, head, code, conflicts, inputDiagnostics) {
  const diagnostics = [...inputDiagnostics];
  const bounded = [];
  for (const conflict of conflicts) {
    const tentative = result("conflict", code, projectId, head, [], [...bounded, conflict], diagnostics);
    if (serializedBytes(tentative) > MAX_EXPRESSION_BYTES) {
      appendUnique2(diagnostics, "conflicts_truncated");
      break;
    }
    bounded.push(conflict);
  }
  let output = result("conflict", code, projectId, head, [], bounded, diagnostics);
  while (serializedBytes(output) > MAX_EXPRESSION_BYTES && bounded.length > 0) {
    bounded.pop();
    appendUnique2(diagnostics, "conflicts_truncated");
    output = result("conflict", code, projectId, head, [], bounded, diagnostics);
  }
  return output;
}
function boundedExpressionResult(status, projectId, head, inputGenes, inputDiagnostics, hardConstraints) {
  const genes = [...inputGenes];
  const diagnostics = [...inputDiagnostics];
  let output = result(status, null, projectId, head, genes, [], diagnostics);
  while (serializedBytes(output) > MAX_EXPRESSION_BYTES) {
    let removable = -1;
    for (let index = genes.length - 1; index >= 0; index -= 1) {
      if (genes[index].kind === "hard_constraint") continue;
      removable = index;
      break;
    }
    if (removable < 0) {
      return hardConstraintOverflow(projectId, head, hardConstraints, diagnostics);
    }
    genes.splice(removable, 1);
    appendUnique2(diagnostics, "expression_truncated");
    output = result(
      genes.length > 0 ? "expressed" : "pass_through",
      null,
      projectId,
      head,
      genes,
      [],
      diagnostics
    );
  }
  return output;
}
function compareGenes(left, right) {
  return KIND_PRIORITY[left.kind] - KIND_PRIORITY[right.kind] || scopeSpecificity(right.scope) - scopeSpecificity(left.scope) || compareText2(left.semantic_key, right.semantic_key) || compareText2(left.gene_id, right.gene_id);
}
function scopeSpecificity(scope) {
  return [...scope.paths, ...scope.modules].reduce((total, value) => total + value.replaceAll("*", "").length + 1, 0);
}
function matchesPath(path, pattern) {
  const normalizedPath = normalizePath(path);
  const normalizedPattern = normalizePath(pattern);
  if (!normalizedPath || !normalizedPattern) return false;
  if (normalizedPattern === "*" || normalizedPattern === "**") return true;
  if (normalizedPattern.endsWith("/")) {
    const prefix = normalizedPattern.slice(0, -1);
    return normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`);
  }
  let source = "";
  for (let index = 0; index < normalizedPattern.length; index += 1) {
    const character = normalizedPattern[index];
    if (character === "*" && normalizedPattern[index + 1] === "*") {
      source += ".*";
      index += 1;
    } else if (character === "*") {
      source += "[^/]*";
    } else {
      source += character.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`, "i").test(normalizedPath);
}
function normalizePath(value) {
  return value.trim().replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/{2,}/g, "/");
}
function validateInput(input) {
  if (!input || typeof input !== "object") throw new Error("EXPRESSION_INPUT_INVALID");
  const projectRoot2 = requiredString4(input.project_root, "project root");
  if (input.git_head !== null) boundedString3(input.git_head, "git head");
  const context = record2(input.task_context, "task context");
  return {
    project_root: projectRoot2,
    git_head: input.git_head,
    task_context: {
      task_kind: boundedString3(context.task_kind, "task kind"),
      operations: contextArray(context.operations, "operations"),
      paths: contextArray(context.paths, "paths"),
      modules: contextArray(context.modules, "modules"),
      regulates: contextArray(context.regulates, "regulates")
    }
  };
}
function validIndexIdentifiers(records) {
  return records.every((record3) => validIndexText(record3.gene_id) && SEMANTIC_KEY_PATTERN2.test(record3.semantic_key) && validIndexText(record3.semantic_key) && HASH_PATTERN8.test(record3.payload_hash) && HASH_PATTERN8.test(record3.constraint_hash) && (record3.git_anchor === null || validIndexText(record3.git_anchor)) && [...record3.scope.paths, ...record3.scope.modules].every(validIndexText) && [
    ...record3.expression_predicates.task_kinds,
    ...record3.expression_predicates.operations,
    ...record3.regulates,
    ...record3.relationships.map(({ gene_id }) => gene_id)
  ].every(validIndexText));
}
function validIndexText(value) {
  return value.length > 0 && Buffer.byteLength(value, "utf8") <= MAX_CONTEXT_TEXT_BYTES && !/[\0\r\n]/.test(value);
}
function result(status, code, projectId, head, genes, conflicts, diagnostics) {
  return {
    status,
    code,
    project_id: projectId,
    ledger_head: head,
    genes,
    conflicts,
    diagnostics: [...diagnostics]
  };
}
function needsObservation(projectId = null) {
  return result("needs_observation", "project_genome_missing", projectId, null, [], [], []);
}
function degraded(projectId, head, code) {
  return result("degraded_pass_through", code, projectId, head, [], [], [code]);
}
function parseScope(value) {
  const scope = record2(value, "scope");
  return {
    paths: stringArray4(scope.paths, "scope paths"),
    modules: stringArray4(scope.modules, "scope modules")
  };
}
function parseAuthority2(value) {
  const authority2 = record2(value, "authority");
  const type = requiredString4(authority2.type, "authority type");
  if (type !== "explicit_user" && type !== "project_policy") {
    throw new Error("EXPRESSION_AUTHORITY_INVALID");
  }
  return {
    type,
    actor_ref: requiredString4(authority2.actor_ref, "authority actor_ref"),
    confirmation_ref: requiredString4(authority2.confirmation_ref, "authority confirmation_ref")
  };
}
function relationshipArray2(value) {
  if (!Array.isArray(value) || value.length > MAX_CONTEXT_ITEMS) {
    throw new Error("EXPRESSION_RELATIONSHIPS_INVALID");
  }
  return value.map((item) => {
    const relationship = record2(item, "relationship");
    const type = requiredString4(relationship.type, "relationship type");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
      throw new Error("EXPRESSION_RELATIONSHIP_TYPE_INVALID");
    }
    return {
      gene_id: requiredString4(relationship.gene_id, "relationship gene_id"),
      type
    };
  });
}
function requiredKind(value) {
  const kind = requiredString4(value, "kind");
  if (!(kind in KIND_PRIORITY)) throw new Error("EXPRESSION_KIND_INVALID");
  return kind;
}
function contextArray(value, label) {
  const values = stringArray4(value, label);
  for (const item of values) boundedString3(item, label);
  return values;
}
function stringArray4(value, label) {
  if (!Array.isArray(value) || value.length > MAX_CONTEXT_ITEMS) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value.map((item) => requiredString4(item, label));
}
function nullableString4(value, label) {
  return value === null ? null : requiredString4(value, label);
}
function requiredString4(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value;
}
function boundedString3(value, label) {
  const text = requiredString4(value, label);
  if (Buffer.byteLength(text, "utf8") > MAX_CONTEXT_TEXT_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return text;
}
function record2(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value;
}
function intersects(left, right) {
  const rightValues = new Set(right);
  return left.some((value) => rightValues.has(value));
}
function uniqueSorted(values) {
  return [...new Set(values)].sort(compareText2);
}
function uniqueRelationships(values) {
  const unique = new Map(values.map((value) => [`${value.gene_id}\0${value.type}`, value]));
  return [...unique.values()].sort((left, right) => compareText2(left.gene_id, right.gene_id) || compareText2(left.type, right.type));
}
function appendUnique2(values, value) {
  if (!values.includes(value)) values.push(value);
}
function serializedBytes(value) {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}
function compareText2(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

// src/tools/expressGenes.ts
async function expressGenes(value, deps) {
  const input = strictRecord(
    value,
    ["project_root", "git_head", "task_context"],
    ["project_root", "git_head", "task_context"],
    "EXPRESS_INPUT_INVALID"
  );
  return new ExpressionEngine({ data_root: requiredDataRoot(deps) }).express({
    project_root: nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4096),
    git_head: nullableString3(input.git_head, "GIT_HEAD_INVALID", 256),
    task_context: taskContext(input.task_context)
  });
}

// src/kernel/observer.ts
import { createHash as createHash4 } from "node:crypto";
import { lstat as lstat7, readFile as readFile8, readdir as readdir6 } from "node:fs/promises";
import { extname, join as join3, relative as relative7, resolve as resolve9 } from "node:path";
import { performance } from "node:perf_hooks";

// src/kernel/legacyImport.ts
import { createHash as createHash3, randomUUID as randomUUID8 } from "node:crypto";
import {
  chmod,
  lstat as lstat6,
  mkdir as mkdir7,
  readFile as readFile7,
  readdir as readdir5,
  rename as rename7,
  rm as rm7,
  writeFile as writeFile2
} from "node:fs/promises";
import { basename as basename5, isAbsolute as isAbsolute6, join as join2, relative as relative6, resolve as resolve8 } from "node:path";
var MAX_LEGACY_ROOTS = 16;
var MAX_LEGACY_FILE_BYTES = 4 * 1024 * 1024;
var MAX_RULE_BYTES = 512;
var KNOWN_LEGACY_NAMES = /* @__PURE__ */ new Set([
  "project-genome.json",
  "project-memory.json",
  "memory.json"
]);
async function collectLegacyCandidates(input) {
  const projectRoot2 = resolve8(requiredString5(input.project_root, "LEGACY_PROJECT_ROOT_INVALID"));
  const roots = input.legacy_roots ?? [];
  if (!Array.isArray(roots) || roots.length > MAX_LEGACY_ROOTS) {
    throw new Error("LEGACY_ROOTS_INVALID");
  }
  const candidates = /* @__PURE__ */ new Map();
  const observations = [];
  const files = [];
  const sourcePaths = await recognizedSourcePaths(projectRoot2, roots);
  for (const sourcePath of sourcePaths) {
    const metadata = await regularFileMetadata(sourcePath);
    if (!metadata || metadata.size > MAX_LEGACY_FILE_BYTES) continue;
    const sourceBytes = await readFile7(sourcePath);
    const hash2 = createHash3("sha256").update(sourceBytes).digest("hex");
    let parsed = null;
    try {
      parsed = JSON.parse(sourceBytes.toString("utf8"));
    } catch {
      parsed = null;
    }
    const displayPath = displaySourcePath(projectRoot2, sourcePath);
    const schema = legacySchema(parsed, sourcePath);
    const file = {
      source_path: sourcePath,
      path: displayPath,
      schema,
      sha256: hash2,
      size_bytes: metadata.size
    };
    files.push(file);
    const evidence = legacyEvidence(file, input.git_anchor ?? null);
    observations.push({
      fact_type: "legacy_source",
      summary: `Legacy project data detected at ${displayPath} (${schema}).`,
      paths: [displayPath],
      evidence_refs: [evidence],
      git_anchor: input.git_anchor ?? null
    });
    for (const candidate2 of candidatesFromLegacy(parsed, evidence)) {
      if (!candidates.has(candidate2.semantic_key)) candidates.set(candidate2.semantic_key, candidate2);
    }
  }
  return {
    observations,
    mutation_candidates: [...candidates.values()].sort((left, right) => compareText3(left.semantic_key, right.semantic_key)),
    files: files.sort((left, right) => compareText3(left.path, right.path))
  };
}
async function writeLegacyRollbackManifest(input) {
  if (input.files.length === 0) return null;
  const root = resolve8(requiredString5(input.project_storage_root, "LEGACY_STORAGE_ROOT_INVALID"));
  const directory = join2(root, "backups");
  await mkdir7(directory, { recursive: true });
  const timestamp = requiredString5(input.created_at, "LEGACY_CREATED_AT_INVALID").replace(/[^0-9A-Za-z.-]/g, "-");
  const target = join2(directory, `legacy-rollback-${timestamp}-${randomUUID8()}.json`);
  const temporary = join2(directory, `.legacy-rollback-${randomUUID8()}.tmp`);
  const manifest = {
    schema_version: "kernel.legacy-rollback.v1",
    created_at: input.created_at,
    files: input.files.map(({ path, schema, sha256, size_bytes }) => ({
      path,
      schema,
      sha256,
      size_bytes
    }))
  };
  try {
    await writeFile2(temporary, `${canonicalJson(manifest)}
`, { encoding: "utf8", flag: "wx" });
    await rename7(temporary, target);
    await chmod(target, 292);
    return target;
  } catch (error2) {
    await rm7(temporary, { force: true }).catch(() => void 0);
    throw error2;
  }
}
async function recognizedSourcePaths(projectRoot2, roots) {
  const paths = /* @__PURE__ */ new Set();
  const defaultPath = join2(projectRoot2, ".codedna", "project-genome.json");
  if (await isRegularFile(defaultPath)) paths.add(resolve8(defaultPath));
  for (const rootValue of roots) {
    const root = resolve8(requiredString5(rootValue, "LEGACY_ROOT_INVALID"));
    let metadata;
    try {
      metadata = await lstat6(root);
    } catch (error2) {
      if (isNodeError7(error2, "ENOENT")) continue;
      throw error2;
    }
    if (metadata.isSymbolicLink()) continue;
    if (metadata.isFile()) {
      if (root.toLowerCase().endsWith(".json")) paths.add(root);
      continue;
    }
    if (!metadata.isDirectory()) continue;
    for (const entry of await readdir5(root, { withFileTypes: true })) {
      if (entry.isFile() && KNOWN_LEGACY_NAMES.has(entry.name.toLowerCase())) {
        paths.add(resolve8(root, entry.name));
      }
    }
  }
  return [...paths].sort(compareText3);
}
function candidatesFromLegacy(value, evidence) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const record3 = value;
  const candidates = [];
  for (const path of stringValues(record3.forbidden_zones)) {
    const normalized = path.trim().replaceAll("\\", "/");
    if (!safeRuleText(normalized)) continue;
    const semanticKey2 = `legacy.forbidden_zone.${semanticFragment(normalized)}`;
    candidates.push(candidate({
      semantic_key: semanticKey2,
      kind: "hard_constraint",
      statement: `Do not modify files matching ${normalized}.`,
      paths: [normalized],
      evidence
    }));
  }
  for (const key of ["explicit_project_rules", "project_rules", "confirmed_rules"]) {
    const requireConfirmed = key !== "explicit_project_rules";
    for (const statement of ruleStatements(record3[key], requireConfirmed)) {
      if (!safeRuleText(statement)) continue;
      candidates.push(candidate({
        semantic_key: `legacy.project_rule.${sha256Canonical(statement).slice(0, 16)}`,
        kind: "contract",
        statement,
        paths: [],
        evidence
      }));
    }
  }
  for (const statement of confirmedProjectMemory(record3)) {
    if (!safeRuleText(statement)) continue;
    candidates.push(candidate({
      semantic_key: `legacy.project_memory.${sha256Canonical(statement).slice(0, 16)}`,
      kind: "preference",
      statement,
      paths: [],
      evidence
    }));
  }
  return candidates.filter((item) => detectSensitiveData(item).length === 0);
}
function candidate(input) {
  return {
    gene_id: deterministicUuid(`${input.evidence.sha256}:${input.semantic_key}`),
    semantic_key: input.semantic_key,
    kind: input.kind,
    statement: input.statement,
    scope: { paths: input.paths, modules: [] },
    expression_predicates: { task_kinds: [], operations: [] },
    regulates: [],
    relationships: [],
    evidence_refs: [input.evidence.evidence_id],
    git_anchor: input.evidence.git_anchor,
    source: "legacy_import"
  };
}
function confirmedProjectMemory(record3) {
  const values = [];
  for (const item of arrayValues(record3.confirmed_project_memory)) {
    if (typeof item === "string") values.push(item);
    else if (isConfirmedProjectRecord(item)) values.push(memoryStatement(item));
  }
  for (const key of ["project_memory", "memory"]) {
    for (const item of arrayValues(record3[key])) {
      if (isConfirmedProjectRecord(item)) values.push(memoryStatement(item));
    }
  }
  return values.filter((value) => value.length > 0);
}
function isConfirmedProjectRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && value.confirmed === true && (value.scope === "project" || value.project_scoped === true);
}
function memoryStatement(value) {
  for (const key of ["statement", "text", "value"]) {
    if (typeof value[key] === "string") return value[key];
  }
  return "";
}
function ruleStatements(value, requireConfirmed) {
  return arrayValues(value).flatMap((item) => {
    if (typeof item === "string") return requireConfirmed ? [] : [item];
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const record3 = item;
    if (requireConfirmed && record3.confirmed !== true) return [];
    return [memoryStatement(record3)].filter((statement) => statement.length > 0);
  });
}
function safeRuleText(value) {
  return value.length > 0 && Buffer.byteLength(value, "utf8") <= MAX_RULE_BYTES;
}
function legacyEvidence(file, gitAnchor) {
  return {
    evidence_id: `legacy-${file.sha256.slice(0, 24)}`,
    kind: "legacy",
    summary: `Legacy source ${file.path} (${file.schema}).`,
    paths: [file.path],
    sha256: file.sha256,
    git_anchor: gitAnchor
  };
}
function legacySchema(value, path) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const schema = value.schema_version;
    if (typeof schema === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(schema)) return schema;
  }
  return `legacy.${basename5(path).toLowerCase()}`;
}
async function regularFileMetadata(path) {
  try {
    const metadata = await lstat6(path);
    return metadata.isFile() && !metadata.isSymbolicLink() ? { size: metadata.size } : null;
  } catch (error2) {
    if (isNodeError7(error2, "ENOENT")) return null;
    throw error2;
  }
}
async function isRegularFile(path) {
  return await regularFileMetadata(path) !== null;
}
function displaySourcePath(projectRoot2, path) {
  const rel = relative6(projectRoot2, path);
  if (rel && !rel.startsWith("..") && !isAbsolute6(rel)) return rel.replaceAll("\\", "/");
  return resolve8(path).replaceAll("\\", "/");
}
function deterministicUuid(seed) {
  const hex = createHash3("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}
function semanticFragment(value) {
  const normalized = value.toLowerCase().replace(/[^a-z0-9._-]/g, "-");
  return normalized.length > 0 ? normalized.slice(0, 128) : sha256Canonical(value).slice(0, 16);
}
function stringValues(value) {
  return arrayValues(value).filter((item) => typeof item === "string");
}
function arrayValues(value) {
  return Array.isArray(value) ? value.slice(0, 64) : [];
}
function requiredString5(value, code) {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  return value;
}
function isNodeError7(error2, code) {
  return error2 instanceof Error && "code" in error2 && error2.code === code;
}
function compareText3(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

// src/kernel/observer.ts
var DEFAULT_MAX_FILES = 5e3;
var DEFAULT_MAX_DEPTH = 6;
var MAX_SCAN_FILES = 1e4;
var MAX_SCAN_DEPTH = 16;
var MAX_MANIFEST_BYTES = 256 * 1024;
var MAX_FACT_ITEMS = 64;
var MAX_TEXT_BYTES = 512;
var MAX_PATH_BYTES = 256;
var IGNORED_DIRECTORIES = /* @__PURE__ */ new Set([
  ".codedna",
  ".git",
  ".hg",
  ".next",
  ".svn",
  ".venv",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "target",
  "venv"
]);
var RECOGNIZED_MANIFESTS = /* @__PURE__ */ new Set([
  "package.json",
  "pyproject.toml",
  "cargo.toml",
  "go.mod"
]);
var TEST_CONFIG_PATTERN = /^(?:jest|vitest|playwright)\.config\.[^.]+$|^(?:pytest\.ini|tox\.ini)$/i;
var HASH_PATTERN9 = /^[0-9a-f]{64}$/;
async function observeProject(rawInput, dependencies) {
  const input = validateObserveInput(rawInput);
  const gitAnchor = input.git_anchor ?? null;
  const dataRoot = resolve9(requiredString6(dependencies.data_root, "OBSERVE_DATA_ROOT_INVALID"));
  const hostEvidence = normalizeHostEvidence(input.host_evidence ?? []);
  const scan = await scanProjectPhenotype({
    project_root: input.project_root,
    max_files: input.max_files,
    max_depth: input.max_depth,
    data_root: dataRoot,
    git_anchor: input.git_anchor,
    host_evidence: hostEvidence
  });
  const legacy = await collectLegacyCandidates({
    project_root: input.project_root,
    legacy_roots: input.legacy_roots,
    git_anchor: input.git_anchor
  });
  if (detectSensitiveData({
    observations: [...scan.observations, ...legacy.observations],
    mutation_candidates: [...scan.mutation_candidates, ...legacy.mutation_candidates]
  }).length > 0) {
    throw new Error("SENSITIVE_PAYLOAD_REJECTED");
  }
  assertObservationBatchBounds(scan.observations, scan.mutation_candidates, scan.scan);
  assertLegacyBatchBounds(legacy.observations, legacy.mutation_candidates);
  const marker = await initializeProjectIdentity({
    project_root: input.project_root,
    continuous_inheritance: input.continuous_inheritance
  }, dependencies.identity);
  const storageRoot = projectStorageRoot(dataRoot, marker.project_id);
  const ledger = new LedgerStore({
    project_storage_root: storageRoot,
    project_id: marker.project_id
  });
  let head = await ledger.readHead();
  if (!head) {
    const initialized = await ledger.append({
      event_type: "project_initialized",
      payload: { marker },
      expected_head: null,
      git_anchor: gitAnchor
    });
    head = initialized.head;
  }
  const state = await loadState(ledger);
  const knownCandidates = /* @__PURE__ */ new Set([
    ...state.genotype.genes.keys(),
    ...state.phenotype.candidates.keys()
  ]);
  const scanCandidates = scan.mutation_candidates.filter(({ gene_id }) => !knownCandidates.has(gene_id));
  const scanAppend = await appendObservationBatch(
    ledger,
    head.event_hash,
    gitAnchor,
    scan.observations,
    scanCandidates,
    scan.scan
  );
  head = scanAppend.append.head;
  for (const candidate2 of scanCandidates) knownCandidates.add(candidate2.gene_id);
  const knownLegacyHashes = new Set(
    [...state.phenotype.observations.values()].flatMap(({ evidence_refs }) => evidence_refs).filter(({ kind, sha256 }) => kind === "legacy" && sha256 !== null).map(({ sha256 }) => sha256)
  );
  const newLegacyFiles = legacy.files.filter(({ sha256 }) => !knownLegacyHashes.has(sha256));
  const newLegacyPaths = new Set(newLegacyFiles.map(({ path }) => path));
  const legacyObservations = legacy.observations.filter(({ paths }) => paths.some((path) => newLegacyPaths.has(path)));
  const legacyCandidates = legacy.mutation_candidates.filter(({ gene_id }) => !knownCandidates.has(gene_id));
  let committedLegacyObservations = [];
  if (legacyObservations.length > 0 || legacyCandidates.length > 0) {
    const legacyAppend = await appendLegacyBatch(
      ledger,
      head.event_hash,
      gitAnchor,
      legacyObservations,
      legacyCandidates
    );
    head = legacyAppend.append.head;
    committedLegacyObservations = legacyAppend.observations;
    await writeLegacyRollbackManifest({
      project_storage_root: storageRoot,
      files: newLegacyFiles,
      created_at: (dependencies.now ?? (() => (/* @__PURE__ */ new Date()).toISOString()))()
    });
  }
  return {
    status: "observed",
    project_id: marker.project_id,
    ledger_head: head.event_hash,
    observations: [...scanAppend.observations, ...committedLegacyObservations],
    mutation_candidates: [...scanCandidates, ...legacyCandidates],
    scan: scan.scan,
    recovery: null
  };
}
async function scanProjectPhenotype(input) {
  const started = performance.now();
  const projectRoot2 = resolve9(requiredString6(input.project_root, "SCAN_PROJECT_ROOT_INVALID"));
  const maxFiles = boundedInteger(input.max_files ?? DEFAULT_MAX_FILES, 1, MAX_SCAN_FILES, "SCAN_MAX_FILES_INVALID");
  const maxDepth = boundedInteger(input.max_depth ?? DEFAULT_MAX_DEPTH, 0, MAX_SCAN_DEPTH, "SCAN_MAX_DEPTH_INVALID");
  const dataRoot = input.data_root ? resolve9(input.data_root) : null;
  const files = [];
  let skippedFiles = 0;
  let truncated = false;
  let visitedEntries = 0;
  let visitBudgetExhausted = false;
  const maxVisitedEntries = Math.min(
    MAX_SCAN_FILES * 4,
    Math.max(maxFiles * 4, maxFiles + 128)
  );
  const visit = async (directory, depth) => {
    if (visitBudgetExhausted) return;
    const entries = (await readdir6(directory, { withFileTypes: true })).sort((left, right) => compareText4(left.name, right.name));
    for (let entryIndex = 0; entryIndex < entries.length; entryIndex += 1) {
      const entry = entries[entryIndex];
      visitedEntries += 1;
      if (visitedEntries > maxVisitedEntries) {
        skippedFiles += entries.length - entryIndex;
        truncated = true;
        visitBudgetExhausted = true;
        return;
      }
      const path = join3(directory, entry.name);
      if (entry.isSymbolicLink()) {
        skippedFiles += 1;
        continue;
      }
      if (entry.isDirectory()) {
        if (IGNORED_DIRECTORIES.has(entry.name.toLowerCase()) || dataRoot !== null && sameOrDescendant(path, dataRoot) || depth >= maxDepth) {
          skippedFiles += 1;
          if (depth >= maxDepth) truncated = true;
          continue;
        }
        await visit(path, depth + 1);
        continue;
      }
      if (!entry.isFile()) {
        skippedFiles += 1;
        continue;
      }
      if (files.length >= maxFiles) {
        skippedFiles += 1;
        truncated = true;
        continue;
      }
      const metadata = await lstat7(path);
      const relativePath = relative7(projectRoot2, path).replaceAll("\\", "/");
      files.push({
        path: boundedObservedPath(relativePath),
        size: metadata.size,
        name: entry.name
      });
    }
  };
  await visit(projectRoot2, 0);
  const scanEvidence = scanEvidenceRef(files, input.git_anchor ?? null);
  const observations = [sourceInventory(files, scanEvidence, input.git_anchor ?? null)];
  const candidates = [];
  const packageFile = files.find(({ path }) => path === "package.json");
  if (packageFile) {
    const packageFacts = await packageJsonFacts(
      projectRoot2,
      packageFile,
      scanEvidence,
      files.map(({ path }) => path)
    );
    observations.push(...packageFacts.observations);
    candidates.push(...packageFacts.candidates);
  }
  const otherManifests = files.filter(({ name }) => RECOGNIZED_MANIFESTS.has(name.toLowerCase()) && name !== "package.json").map(({ path }) => path).sort(compareText4);
  if (otherManifests.length > 0) {
    observations.push({
      fact_type: "dependency_manifests",
      summary: `Detected dependency manifests: ${otherManifests.slice(0, 16).join(", ")}.`,
      paths: otherManifests.slice(0, MAX_FACT_ITEMS),
      evidence_refs: [scanEvidence],
      git_anchor: input.git_anchor ?? null
    });
  }
  const testConfigs = files.filter(({ name }) => TEST_CONFIG_PATTERN.test(name)).map(({ path }) => path).sort(compareText4);
  if (testConfigs.length > 0) {
    observations.push({
      fact_type: "test_configuration",
      summary: `Detected ${testConfigs.length} test configuration file(s).`,
      paths: testConfigs.slice(0, MAX_FACT_ITEMS),
      evidence_refs: [scanEvidence],
      git_anchor: input.git_anchor ?? null
    });
  }
  for (const evidence of input.host_evidence ?? []) {
    observations.push({
      fact_type: "host_evidence",
      summary: evidence.summary,
      paths: [...evidence.paths],
      evidence_refs: [{ ...evidence, paths: [...evidence.paths] }],
      git_anchor: evidence.git_anchor
    });
  }
  return {
    observations: observations.slice(0, MAX_FACT_ITEMS),
    mutation_candidates: candidates.slice(0, MAX_FACT_ITEMS),
    scan: {
      scanned_files: files.length,
      skipped_files: skippedFiles,
      truncated,
      elapsed_ms: Number((performance.now() - started).toFixed(3))
    }
  };
}
async function packageJsonFacts(projectRoot2, file, evidence, scannedPaths) {
  if (file.size > MAX_MANIFEST_BYTES) return { observations: [], candidates: [] };
  let value;
  try {
    value = JSON.parse(await readFile8(join3(projectRoot2, "package.json"), "utf8"));
  } catch {
    return { observations: [], candidates: [] };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { observations: [], candidates: [] };
  }
  const packageJson = value;
  const observations = [];
  const candidates = [];
  const packageManager = typeof packageJson.packageManager === "string" ? packageJson.packageManager.split("@")[0] : inferredPackageManager(scannedPaths);
  if (packageManager && detectSensitiveData(packageManager).length === 0) {
    observations.push({
      fact_type: "package_manager",
      summary: `Project package manager: ${boundedText(packageManager, "PACKAGE_MANAGER_INVALID")}.`,
      paths: ["package.json"],
      evidence_refs: [evidence],
      git_anchor: evidence.git_anchor
    });
  }
  const dependencyNames = ["dependencies", "devDependencies"].flatMap((key) => objectKeys(packageJson[key])).filter((name) => /^[A-Za-z0-9@._/-]{1,128}$/.test(name) && detectSensitiveData(name).length === 0).sort(compareText4).slice(0, 32);
  if (dependencyNames.length > 0) {
    observations.push({
      fact_type: "dependencies",
      summary: `Declared package dependencies include: ${dependencyNames.join(", ")}.`,
      paths: ["package.json"],
      evidence_refs: [evidence],
      git_anchor: evidence.git_anchor
    });
  }
  const scripts = objectRecord(packageJson.scripts);
  const testCommand = scripts && typeof scripts.test === "string" ? scripts.test.trim() : "";
  if (testCommand.length > 0 && Buffer.byteLength(testCommand, "utf8") <= 384 && !/[\0\r\n]/.test(testCommand) && detectSensitiveData(testCommand).length === 0 && !/(?:no test specified|^echo\s+['"]?error)/i.test(testCommand)) {
    candidates.push({
      gene_id: deterministicUuid2(`test.command:${testCommand}`),
      semantic_key: "test.command",
      kind: "contract",
      statement: `Use \`${testCommand}\` as the project test command.`,
      scope: { paths: [], modules: [] },
      expression_predicates: { task_kinds: [], operations: ["test"] },
      regulates: ["testing"],
      relationships: [],
      evidence_refs: [evidence.evidence_id],
      git_anchor: evidence.git_anchor,
      source: "observation"
    });
  }
  return { observations, candidates };
}
async function appendObservationBatch(ledger, expectedHead, gitAnchor, drafts, candidates, scan) {
  let observations = [];
  const append = await ledger.append({
    event_type: "observation_recorded",
    payload: (eventId) => {
      observations = materializeObservations(drafts, eventId);
      const payload = {
        observations,
        mutation_candidates: candidates,
        scan
      };
      assertObservationPayloadBounds(payload);
      return payload;
    },
    expected_head: expectedHead,
    git_anchor: gitAnchor
  });
  return { append, observations };
}
async function appendLegacyBatch(ledger, expectedHead, gitAnchor, drafts, candidates) {
  let observations = [];
  const append = await ledger.append({
    event_type: "legacy_imported",
    payload: (eventId) => {
      observations = materializeObservations(drafts, eventId);
      const payload = { observations, mutation_candidates: candidates };
      assertLegacyPayloadBounds(payload);
      return payload;
    },
    expected_head: expectedHead,
    git_anchor: gitAnchor
  });
  return { append, observations };
}
function assertObservationBatchBounds(drafts, candidates, scan) {
  assertObservationPayloadBounds({
    observations: materializeObservations(
      drafts,
      "00000000-0000-4000-8000-000000000000"
    ),
    mutation_candidates: candidates,
    scan
  });
}
function assertLegacyBatchBounds(drafts, candidates) {
  assertLegacyPayloadBounds({
    observations: materializeObservations(
      drafts,
      "00000000-0000-4000-8000-000000000000"
    ),
    mutation_candidates: candidates
  });
}
function assertObservationPayloadBounds(payload) {
  assertPayloadBounds(payload, {
    label: "observation payload",
    max_bytes: 65536,
    max_items: MAX_FACT_ITEMS,
    max_depth: 12
  });
}
function assertLegacyPayloadBounds(payload) {
  assertPayloadBounds(payload, {
    label: "legacy import payload",
    max_bytes: 65536,
    max_items: MAX_FACT_ITEMS,
    max_depth: 12
  });
}
function materializeObservations(drafts, eventId) {
  return drafts.map((draft, index) => ({
    ...draft,
    paths: [...draft.paths],
    evidence_refs: draft.evidence_refs.map((evidence) => ({
      ...evidence,
      paths: [...evidence.paths]
    })),
    observation_id: `${eventId}:observation:${index}`,
    created_event_id: eventId
  }));
}
async function loadState(ledger) {
  const events = await ledger.readCommittedEvents();
  return reduceKernelState(events, async (hash2) => (await ledger.readPayload(hash2)).value);
}
function sourceInventory(files, evidence, gitAnchor) {
  const extensions = /* @__PURE__ */ new Map();
  let totalBytes = 0;
  for (const file of files) {
    totalBytes += file.size;
    const extension = extname(file.path).toLowerCase() || "[none]";
    extensions.set(extension, (extensions.get(extension) ?? 0) + 1);
  }
  const extensionSummary = [...extensions].sort(([left], [right]) => compareText4(left, right)).slice(0, 16).map(([extension, count]) => `${extension}:${count}`).join(", ");
  return {
    fact_type: "source_inventory",
    summary: `Observed ${files.length} project files (${totalBytes} bytes); extensions: ${extensionSummary || "none"}.`,
    paths: files.map(({ path }) => path).slice(0, MAX_FACT_ITEMS),
    evidence_refs: [evidence],
    git_anchor: gitAnchor
  };
}
function scanEvidenceRef(files, gitAnchor) {
  const digest = createHash4("sha256");
  for (const file of files) {
    digest.update(file.path);
    digest.update("\0");
    digest.update(String(file.size));
    digest.update("\0");
  }
  const sha = digest.digest("hex");
  return {
    evidence_id: `scan-${sha.slice(0, 24)}`,
    kind: "project_scan",
    summary: `Bounded project inventory of ${files.length} files.`,
    paths: files.map(({ path }) => path).slice(0, MAX_FACT_ITEMS),
    sha256: sha,
    git_anchor: gitAnchor
  };
}
function normalizeHostEvidence(values) {
  if (!Array.isArray(values) || values.length > MAX_FACT_ITEMS) {
    throw new Error("HOST_EVIDENCE_INVALID");
  }
  if (detectSensitiveData(values).length > 0) throw new Error("SENSITIVE_PAYLOAD_REJECTED");
  const seen = /* @__PURE__ */ new Set();
  return values.map((value) => {
    if (!value || typeof value !== "object") throw new Error("HOST_EVIDENCE_INVALID");
    const evidenceId = boundedText(value.evidence_id, "HOST_EVIDENCE_ID_INVALID");
    if (seen.has(evidenceId)) throw new Error("HOST_EVIDENCE_DUPLICATE");
    seen.add(evidenceId);
    if (![
      "project_scan",
      "git",
      "test",
      "build",
      "ui",
      "performance",
      "host",
      "legacy"
    ].includes(value.kind)) {
      throw new Error("HOST_EVIDENCE_KIND_INVALID");
    }
    if (!Array.isArray(value.paths) || value.paths.length > MAX_FACT_ITEMS) {
      throw new Error("HOST_EVIDENCE_PATHS_INVALID");
    }
    if (value.sha256 !== null && !HASH_PATTERN9.test(value.sha256)) {
      throw new Error("HOST_EVIDENCE_HASH_INVALID");
    }
    return {
      evidence_id: evidenceId,
      kind: value.kind,
      summary: boundedText(value.summary, "HOST_EVIDENCE_SUMMARY_INVALID"),
      paths: value.paths.map((path) => boundedPathText(
        path,
        "HOST_EVIDENCE_PATH_INVALID"
      )),
      sha256: value.sha256,
      git_anchor: value.git_anchor === null ? null : boundedText(value.git_anchor, "HOST_EVIDENCE_GIT_ANCHOR_INVALID")
    };
  });
}
function validateObserveInput(input) {
  if (!input || typeof input !== "object") throw new Error("OBSERVE_INPUT_INVALID");
  if (!["initialize", "milestone", "post_task"].includes(input.mode)) {
    throw new Error("OBSERVE_MODE_INVALID");
  }
  if (input.continuous_inheritance !== void 0 && typeof input.continuous_inheritance !== "boolean") {
    throw new Error("CONTINUOUS_INHERITANCE_INVALID");
  }
  if (input.git_anchor !== void 0 && input.git_anchor !== null) {
    boundedText(input.git_anchor, "OBSERVE_GIT_ANCHOR_INVALID");
  }
  return {
    ...input,
    project_root: requiredString6(input.project_root, "OBSERVE_PROJECT_ROOT_INVALID"),
    max_files: input.max_files === void 0 ? void 0 : boundedInteger(input.max_files, 1, MAX_SCAN_FILES, "SCAN_MAX_FILES_INVALID"),
    max_depth: input.max_depth === void 0 ? void 0 : boundedInteger(input.max_depth, 0, MAX_SCAN_DEPTH, "SCAN_MAX_DEPTH_INVALID"),
    host_evidence: input.host_evidence ?? [],
    legacy_roots: input.legacy_roots ?? [],
    git_anchor: input.git_anchor ?? null
  };
}
function deterministicUuid2(seed) {
  const hex = createHash4("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}
function inferredPackageManager(paths) {
  if (paths.includes("pnpm-lock.yaml")) return "pnpm";
  if (paths.includes("yarn.lock")) return "yarn";
  if (paths.includes("bun.lock") || paths.includes("bun.lockb")) return "bun";
  if (paths.includes("package-lock.json") || paths.includes("npm-shrinkwrap.json")) return "npm";
  return null;
}
function sameOrDescendant(path, root) {
  const rel = relative7(root, resolve9(path));
  return rel === "" || !rel.startsWith("..") && !rel.includes(":");
}
function objectKeys(value) {
  const record3 = objectRecord(value);
  return record3 ? Object.keys(record3) : [];
}
function objectRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function boundedInteger(value, minimum, maximum, code) {
  if (!Number.isInteger(value) || Number(value) < minimum || Number(value) > maximum) {
    throw new Error(code);
  }
  return Number(value);
}
function boundedText(value, code) {
  const text = requiredString6(value, code);
  if (Buffer.byteLength(text, "utf8") > MAX_TEXT_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(code);
  }
  return text;
}
function boundedPathText(value, code) {
  const text = requiredString6(value, code);
  if (Buffer.byteLength(text, "utf8") > MAX_PATH_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(code);
  }
  return text;
}
function boundedObservedPath(value) {
  if (Buffer.byteLength(value, "utf8") <= MAX_PATH_BYTES) return value;
  return `[long-path:${createHash4("sha256").update(value).digest("hex")}]`;
}
function requiredString6(value, code) {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  return value;
}
function compareText4(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

// src/tools/observeProject.ts
async function observeProject2(value, deps) {
  const input = strictRecord(value, [
    "project_root",
    "mode",
    "continuous_inheritance",
    "max_files",
    "max_depth",
    "host_evidence",
    "legacy_roots",
    "git_anchor"
  ], ["project_root", "mode"], "OBSERVE_INPUT_INVALID");
  const projectRoot2 = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4096);
  const mode = nonemptyString(input.mode, "OBSERVE_MODE_INVALID");
  if (!["initialize", "milestone", "post_task", "recover"].includes(mode)) {
    throw new Error("OBSERVE_MODE_INVALID");
  }
  if (mode === "recover") {
    const extra = Object.keys(input).filter((key) => !["project_root", "mode"].includes(key));
    if (extra.length > 0) throw new Error("RECOVER_INPUT_FIELDS_INVALID");
    const { project_id, ledger } = await initializedLedger(projectRoot2, deps);
    const recovery = await ledger.recover();
    const head = await ledger.readHead();
    return {
      status: "recovered",
      project_id,
      ledger_head: head?.event_hash ?? "",
      observations: [],
      mutation_candidates: [],
      scan: { scanned_files: 0, skipped_files: 0, truncated: false, elapsed_ms: 0 },
      recovery: {
        recovered: recovery.recovered,
        quarantined_count: recovery.quarantined_paths.length,
        completed_erasure_count: recovery.completed_erasure_hashes.length
      }
    };
  }
  if (input.continuous_inheritance !== void 0 && typeof input.continuous_inheritance !== "boolean") {
    throw new Error("CONTINUOUS_INHERITANCE_INVALID");
  }
  return observeProject({
    project_root: projectRoot2,
    mode,
    continuous_inheritance: input.continuous_inheritance,
    max_files: optionalInteger(input.max_files, "MAX_FILES_INVALID"),
    max_depth: optionalInteger(input.max_depth, "MAX_DEPTH_INVALID"),
    host_evidence: input.host_evidence === void 0 ? [] : evidenceRefs(input.host_evidence),
    legacy_roots: input.legacy_roots === void 0 ? [] : stringArray3(input.legacy_roots, "LEGACY_ROOTS_INVALID"),
    git_anchor: input.git_anchor === void 0 ? null : nullableString3(input.git_anchor, "GIT_ANCHOR_INVALID", 256)
  }, {
    data_root: deps.data_root,
    identity: deps.identity,
    now: deps.now
  });
}
function optionalInteger(value, code) {
  if (value === void 0) return void 0;
  if (!Number.isInteger(value)) throw new Error(code);
  return Number(value);
}

// src/tools/proposeMutation.ts
async function proposeMutation(value, deps) {
  const input = strictRecord(value, [
    "project_root",
    "expected_head",
    "action",
    "semantic_key",
    "candidate_gene",
    "target_gene_id",
    "relationships",
    "evidence_refs",
    "git_anchor",
    "authority"
  ], [
    "project_root",
    "expected_head",
    "action",
    "semantic_key",
    "candidate_gene",
    "target_gene_id",
    "relationships",
    "evidence_refs",
    "git_anchor",
    "authority"
  ], "PROPOSE_INPUT_INVALID");
  const projectRoot2 = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4096);
  const action = nonemptyString(input.action, "PROPOSAL_ACTION_INVALID");
  if (!["introduce", "supersede", "revoke", "erase"].includes(action)) {
    throw new Error("PROPOSAL_ACTION_INVALID");
  }
  const proposal = {
    expected_head: hashString(input.expected_head, "EXPECTED_HEAD_INVALID"),
    action,
    semantic_key: nonemptyString(input.semantic_key, "SEMANTIC_KEY_INVALID", 128),
    candidate_gene: input.candidate_gene === null ? null : geneDraft(input.candidate_gene),
    target_gene_id: input.target_gene_id === null ? null : uuidString(input.target_gene_id, "TARGET_GENE_ID_INVALID"),
    relationships: relationships(input.relationships),
    evidence_refs: stringArray3(input.evidence_refs, "EVIDENCE_REFS_INVALID"),
    git_anchor: nullableString3(input.git_anchor, "GIT_ANCHOR_INVALID", 256),
    authority: authority(input.authority)
  };
  const initialized = await initializedLedger(projectRoot2, deps);
  return new MutationService({
    ledger: initialized.ledger,
    project_id: initialized.project_id
  }).propose(proposal);
}

// src/server.ts
var toolHandlers = {
  codedna_express_genes: expressGenes,
  codedna_observe_project: observeProject2,
  codedna_propose_mutation: proposeMutation,
  codedna_decide_mutation: decideMutation
};
function systemDependencies() {
  return { data_root: resolveKernelDataRoot(process.env, homedir()) };
}
function createCodeDnaServer(deps = systemDependencies()) {
  const server = new Server(
    { name: "codedna", version: "0.2.0" },
    { capabilities: { tools: {} } }
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [...toolDefinitions]
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    if (!isCodeDnaToolName(name)) return errorResult("UNKNOWN_CODEDNA_TOOL", name);
    try {
      return successResult(await toolHandlers[name](request.params.arguments ?? {}, deps));
    } catch (error2) {
      return errorResult(errorCode(error2), name);
    }
  });
  return server;
}
function successResult(payload) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload
  };
}
function errorResult(code, tool) {
  const payload = { error: code, tool };
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload
  };
}
function isCodeDnaToolName(value) {
  return Object.prototype.hasOwnProperty.call(toolHandlers, value);
}
function errorCode(error2) {
  if (!(error2 instanceof Error)) return "CODEDNA_TOOL_FAILED";
  const match = /^([A-Z][A-Z0-9_]*)(?::([A-Z][A-Z0-9_]*))?(?::|$)/.exec(error2.message);
  if (!match) return "CODEDNA_TOOL_FAILED";
  return match[2] ? `${match[1]}:${match[2]}` : match[1];
}
async function main() {
  const server = createCodeDnaServer();
  await server.connect(new StdioServerTransport());
}
if (process.argv[1] && resolve10(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
export {
  createCodeDnaServer,
  errorResult,
  successResult,
  systemDependencies
};
