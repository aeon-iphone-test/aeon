// Stack-local proof that a mature farm has a real Field Tools order, not a housing purchase.
let order;
export function withIndustrialOrder(plan,run){
 const prior=order;order=plan;
 try{return run();}finally{order=prior;}
}
export const industrialFieldDestination=(base,route)=>Boolean(order&&route.id===order.road&&route.to===order.to&&
  base.world.seed===order.seed&&base.turn===order.turn);
