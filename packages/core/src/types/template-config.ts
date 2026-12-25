import type {
  BuiltinRuleEdits,
  CustomProxyGroup,
  CustomRule,
  CustomRuleSet,
  HealthCheckOptions,
  LoadBalanceStrategy,
  ProxyGroupAdvancedConfig,
  ProxyGroupGroupType,
  TemplateType,
} from "./config";

// 中转代理组（使用 dialer-proxy 语法）
export interface DialerProxyGroup extends HealthCheckOptions {
  id: string;
  enabled?: boolean; // 默认启用；停用后不会写入配置
  name: string; // 组名，如 "美国中转"
  relayNodes: string[]; // 用于中转的节点名称列表
  type: ProxyGroupGroupType; // 组类型
  strategy?: LoadBalanceStrategy; // 负载均衡策略，仅 type=load-balance 时生效
  targetNodes: string[]; // 使用此中转的落地节点名称列表
}

export type SubBoostTemplateConfig = HealthCheckOptions & {
  schema?: "subboost-template-config/v1";
  template: TemplateType;
  enabledProxyGroups: string[];
  hiddenProxyGroups?: string[];
  customProxyGroups: CustomProxyGroup[];
  proxyGroupAdvanced?: Record<string, ProxyGroupAdvancedConfig>;
  proxyGroupAdvancedModeEnabled?: boolean;
  customRuleSets: CustomRuleSet[];
  builtinRuleEdits?: BuiltinRuleEdits;
  customRules: CustomRule[];
  proxyGroupOrder?: string[];
  ruleOrder?: string[];
  lockedRuleKeys?: string[];
  cnIpNoResolve?: boolean;
  experimentalCnUseCnRuleSet?: boolean;
  dialerProxyGroups: DialerProxyGroup[];
  proxyGroupNameOverrides?: Record<string, string>;
  dnsYaml: string;
  mixedPort: number;
  allowLan: boolean;
  testUrl: string;
  testInterval: number;
  sharedHealthChecks?: boolean;
  ruleProviderBaseUrl: string;
};
