// Keep evidence scope in customer copy. Only reject internal review boilerplate and requests for proof.
const internal = /(?:样本量未披露|未披露样本量|仅核到官网公开文字|非[^，。；\n]{1,12}单独销售额|委托主张[^，。；\n]{0,8}不是第三方验证|(?:请|待|需)(?:客户|甲方)?(?:补充|补交|补齐)(?:提供)?(?:产品)?(?:检测|证明|实测|报告|规格))/u;
export function hasReviewCopy(text) {
  return internal.test(String(text ?? '').normalize('NFKC').replace(/\s+/gu,''));
}
