import type { PricingExampleModel, PricingPlan } from '@/types'

/** 用户价（元/秒）= 模型折后成本 + 档位盈利 */
export function yuanPerSecond(model: PricingExampleModel, plan: PricingPlan): number {
  return model.discountedCostPerSecond + plan.profitPerSecond
}

/** 积分 ↔ 人民币（展示用固定换算） */
export function yuanToPoints(yuan: number, yuanPerPoint: number): number {
  if (!yuanPerPoint) return 0
  return Math.round(yuan / yuanPerPoint)
}

export function pointsToYuan(points: number, yuanPerPoint: number): number {
  return points * yuanPerPoint
}

export interface TierExampleCost {
  planId: string
  yuanPerSec: number
  pointsPerSec: number
  totalYuan: number
  points: number
  saveYuan: number
  savePoints: number
  isBase: boolean
}

/** 同模型、同时长下各档费用，相对入门档算节省 */
export function buildTierExampleCosts(
  model: PricingExampleModel,
  plans: PricingPlan[],
  durationSec: number,
  yuanPerPoint: number,
  basePlanId: string,
): TierExampleCost[] {
  const base = plans.find((p) => p.id === basePlanId) ?? plans[0]
  const baseYuan = base ? yuanPerSecond(model, base) * durationSec : 0
  const basePoints = yuanToPoints(baseYuan, yuanPerPoint)

  return plans.map((plan) => {
    const yuanPerSec = yuanPerSecond(model, plan)
    const totalYuan = roundMoney(yuanPerSec * durationSec)
    const points = yuanToPoints(totalYuan, yuanPerPoint)
    const isBase = plan.id === base?.id
    return {
      planId: plan.id,
      yuanPerSec,
      pointsPerSec: yuanPerPoint ? yuanPerSec / yuanPerPoint : 0,
      totalYuan,
      points,
      saveYuan: isBase ? 0 : roundMoney(Math.max(0, baseYuan - totalYuan)),
      savePoints: isBase ? 0 : Math.max(0, basePoints - points),
      isBase,
    }
  })
}

/** 模型折扣是否有效（用于展示；无效时显示 -） */
export function hasModelDiscount(model: PricingExampleModel): boolean {
  return model.modelDiscount != null && model.modelDiscount > 0 && model.modelDiscount < 10
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}
