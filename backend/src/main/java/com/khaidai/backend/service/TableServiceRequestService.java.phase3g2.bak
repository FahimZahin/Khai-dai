package com.khaidai.backend.service;
import com.khaidai.backend.dto.CreateTableServiceRequest;
import com.khaidai.backend.dto.TableServiceRequestResponse;
import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.TableRepository;
import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.TableServiceRequestRepository;
import com.khaidai.backend.repository.StaffRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
@Service
public class TableServiceRequestService {
private static final List<TableServiceRequestStatus> ACTIVE=List.of(TableServiceRequestStatus.OPEN);
private final TableRepository tableRepository;
private final OrderRepository orderRepository;
private final TableServiceRequestRepository requestRepository;
private final StaffRepository staffRepository;
private final WaiterAuthService waiterAuthService;
public TableServiceRequestService(TableRepository tableRepository,TableServiceRequestRepository requestRepository,StaffRepository staffRepository,WaiterAuthService waiterAuthService,OrderRepository orderRepository){
this.tableRepository=tableRepository;
this.requestRepository=requestRepository;
this.staffRepository=staffRepository;
this.waiterAuthService=waiterAuthService;
this.orderRepository=orderRepository;
}
@Transactional
public TableServiceRequestResponse create(CreateTableServiceRequest request){
if(request==null||request.tableToken()==null||request.tableToken().isBlank()||request.requestType()==null){
throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A valid table QR token and request type are required.");
}
RestaurantTable table=tableRepository.findByQrTokenAndActiveTrue(request.tableToken().trim())
.orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Invalid or inactive restaurant table."));
if(requestRepository.existsByTable_IdAndRequestTypeAndStatusIn(table.getId(),request.requestType(),ACTIVE)){
throw new ResponseStatusException(HttpStatus.CONFLICT,"This request is already active for your table.");
}
List<StaffMember> waiters=staffRepository.findActiveWaitersForDispatch(StaffRole.WAITER);
Long lastAssigned=dispatchQueuedRequests(waiters);
TableServiceRequest serviceRequest=new TableServiceRequest(table,request.requestType());
if(!waiters.isEmpty()){
serviceRequest.assignTo(chooseWaiter(waiters,lastAssigned));
}
return toResponse(requestRepository.saveAndFlush(serviceRequest));
}
@Transactional
public List<TableServiceRequestResponse> getActive(String authorization){
var waiter=waiterAuthService.authenticate(authorization);
List<StaffMember> waiters=staffRepository.findActiveWaitersForDispatch(StaffRole.WAITER);
dispatchQueuedRequests(waiters);
return requestRepository.findAllByAssignedWaiter_IdAndStatusInOrderByCreatedAtAsc(waiter.chefId(),ACTIVE)
.stream().map(this::toResponse).toList();
}
@Transactional(readOnly=true)
public List<TableServiceRequestResponse> getHistory(String authorization){
var waiter=waiterAuthService.authenticate(authorization);
return requestRepository.findAllByAssignedWaiter_IdAndStatusOrderByCompletedAtDesc(waiter.chefId(),TableServiceRequestStatus.COMPLETED)
.stream().limit(100).map(this::toResponse).toList();
}
@Transactional
public TableServiceRequestResponse complete(Long requestId,String authorization){
var waiter=waiterAuthService.authenticate(authorization);
TableServiceRequest request=requestRepository.findById(requestId)
.orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Service request not found."));
if(request.getAssignedWaiter()==null||!request.getAssignedWaiter().getId().equals(waiter.chefId())){
throw new ResponseStatusException(HttpStatus.FORBIDDEN,"This request is not assigned to you.");
}
if(request.getStatus()!=TableServiceRequestStatus.OPEN){
throw new ResponseStatusException(HttpStatus.CONFLICT,"This request has already been completed.");
}
request.complete();
return toResponse(requestRepository.save(request));
}
private Long dispatchQueuedRequests(List<StaffMember> waiters){
if(waiters.isEmpty())return null;
Long lastAssigned=requestRepository.findTopByAssignedWaiterIsNotNullOrderByCreatedAtDesc()
.map(r->r.getAssignedWaiter().getId()).orElse(null);
List<TableServiceRequest> queued=requestRepository.findAllByAssignedWaiterIsNullAndStatusOrderByCreatedAtAsc(TableServiceRequestStatus.OPEN);
for(TableServiceRequest pending:queued){
StaffMember selected=chooseWaiter(waiters,lastAssigned);
pending.assignTo(selected);
requestRepository.saveAndFlush(pending);
lastAssigned=selected.getId();
}
return lastAssigned;
}
private StaffMember chooseWaiter(List<StaffMember> waiters,Long lastAssignedId){
long lowest=Long.MAX_VALUE;
List<StaffMember> leastLoaded=new ArrayList<>();
for(StaffMember waiter:waiters){
long activeRequests=requestRepository.countByAssignedWaiter_IdAndStatus(waiter.getId(),TableServiceRequestStatus.OPEN);
long readyOrders=orderRepository.countByRestaurantTable_AssignedWaiter_IdAndStatus(waiter.getId(),OrderStatus.READY);
long workload=activeRequests+readyOrders;
if(workload<lowest){lowest=workload;leastLoaded.clear();leastLoaded.add(waiter);}
else if(workload==lowest){leastLoaded.add(waiter);}
}
if(lastAssignedId!=null&&!leastLoaded.isEmpty()){
for(int i=0;i<leastLoaded.size();i++){
if(leastLoaded.get(i).getId().equals(lastAssignedId)){
return leastLoaded.get((i+1)%leastLoaded.size());
}
}
}
return leastLoaded.get(0);
}
private TableServiceRequestResponse toResponse(TableServiceRequest request){
return new TableServiceRequestResponse(request.getId(),request.getTable().getTableNumber(),request.getRequestType(),request.getStatus(),request.getCreatedAt(),request.getCompletedAt());
}
}