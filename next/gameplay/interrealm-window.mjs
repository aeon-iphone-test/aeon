                                                      

/** Trade is delivered in the committed season, not the preceding planning snapshot. */
export function trucePermitsDelivery(relation                      , deliveryTurn        )          {
  return Number.isSafeInteger(deliveryTurn) && deliveryTurn > 0 &&
    relation?.stance === 'truce' && Number.isSafeInteger(relation.until) &&
    relation.until > deliveryTurn;
}
