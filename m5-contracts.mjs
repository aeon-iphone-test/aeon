                                                    
                                                                  
export const SCENARIOS=['riverlands','uplands']         ;
                                              
export const TECHNOLOGIES=['granaries','surveying','toolmaking','civic-records','logistics']         ;
                                                   
                                                             
                                                                                                                                     
                                                                                              
                                                                                                                                 
                           
                                                                          
                                                             
                                                            
                                                                                 
                                                                                               
                                                                           
                         
                                                          
                                                                              
 
                                                                                                                                     
                           
                                                                                                      
                                                                 
                                                                                            
 
export const SCENARIO_CONFIG=Object.freeze({
 riverlands:Object.freeze({seed:2026,width:24,height:16}),
 uplands:Object.freeze({seed:1917,width:24,height:16}),
});
export const RESEARCH=Object.freeze({
 granaries:Object.freeze({knowledge:2,wood:2,era:'foundation',effect:'Eligible food-focused towns gain 1 food after each season.'}),
 surveying:Object.freeze({knowledge:2,wood:1,era:'foundation',effect:'An uncontested new outpost refunds 1 wood.'}),
 toolmaking:Object.freeze({knowledge:3,wood:2,era:'agrarian',effect:'An industry town spends 1 ore and 1 wood to make 1 extra tool if stock is below 4.'}),
 'civic-records':Object.freeze({knowledge:3,wood:1,era:'agrarian',effect:'A compact opened after an outpost has been claimed refunds 1 knowledge.'}),
 logistics:Object.freeze({knowledge:4,wood:2,era:'industrial',effect:'A successful domestic shipment refunds 1 wood per origin and season.'}),
});
