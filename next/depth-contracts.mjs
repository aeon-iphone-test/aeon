// D1 brand-new sandbox. Existing v1–v4 campaigns and saves remain untouched.
export const DEPTH_VERSION = 5         ;
export const STOCK = ["food", "timber", "ore", "tools"]         ;
                                            
                                                       
                                                                         
                                                   
                                   
                                                                             
                                                                          
                       
                                                                                         
                                                                                       
                                                            
 
                        
                                                                                                          
 
                       
                                                                    
                                                                                                    
                                                                          
                           
                            
                                        
 
                                                                                                        
export function routeLoadMatches(load        ,good        )                   {
  return good==="food"?(load==="reserve"||load==="food-buffer"):good==="tools"?(load==="tools-surplus"||load==="tools-buffer"||load==="tools-order"):good==="timber"&&(load==="workshop-stock"||load==="ore-road-timber");
}
                        
                                                                                           
                                                                                     
                                                                  
                               
                            
 
                             
                                                                              
                                                                              
 
                             
                                                                                       
                                                                                             
                                                                 
 
                          
                                                                            
                                                                                                                                            
                                                                                                            
                                                                                       
                                                                                
                                                             
                                                                                                 
                                                               
                                                                  
                                                                                                                                                               
                                                                                                                
                                                                   
                                                                                                                    
                                                                    
                                                            
                                 
                         
                                                     
                                                    
                                                                                                                 
                            
                               
                                                   
                                                                       
 
                                                                                                           
                            
                         
                                             
                                                               
 
                              
                                                      
                                                      
                                    
 
export const TOOL_HOUSING = Object.freeze({beds:4,timber:2,tools:2,max:20});
export const ZERO_STOCK        = Object.freeze({food:0,timber:0,ore:0,tools:0});
export const ZERO_LEDGER             = Object.freeze({produced:ZERO_STOCK,consumed:ZERO_STOCK,spoiled:ZERO_STOCK,births:0,deaths:0,migrated:0});

export const WORKSHOP_PROVISION_COST=Object.freeze({timber:2,tools:1});
