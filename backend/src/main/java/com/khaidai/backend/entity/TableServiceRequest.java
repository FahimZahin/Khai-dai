package com.khaidai.backend.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity
@Table(name="table_service_requests",indexes={
@Index(name="idx_table_service_request_status",columnList="status, created_at"),
@Index(name="idx_table_service_request_table",columnList="table_id, status"),
@Index(name="idx_table_service_request_waiter",columnList="assigned_waiter_id, status, created_at")
})
public class TableServiceRequest {
@Id
@GeneratedValue(strategy=GenerationType.IDENTITY)
private Long id;
@ManyToOne(fetch=FetchType.LAZY,optional=false)
@JoinColumn(name="table_id",nullable=false)
private RestaurantTable table;
@ManyToOne(fetch=FetchType.LAZY)
@JoinColumn(name="assigned_waiter_id")
private StaffMember assignedWaiter;
@Enumerated(EnumType.STRING)
@Column(name="request_type",nullable=false,length=30)
private TableServiceRequestType requestType;
@Enumerated(EnumType.STRING)
@Column(nullable=false,length=20)
private TableServiceRequestStatus status=TableServiceRequestStatus.OPEN;
@Column(name="created_at",nullable=false,updatable=false)
private Instant createdAt;
@Column(name="acknowledged_at")
private Instant acknowledgedAt;
public Instant getAcknowledgedAt(){return acknowledgedAt;}
@Column(name="completed_at")
private Instant completedAt;
protected TableServiceRequest(){}
public TableServiceRequest(RestaurantTable table,TableServiceRequestType requestType){
this.table=table;
this.requestType=requestType;
this.status=TableServiceRequestStatus.OPEN;
}
@PrePersist
protected void onCreate(){if(createdAt==null)createdAt=Instant.now();}
public void assignTo(StaffMember waiter){this.assignedWaiter=waiter;}
public void complete(){this.status=TableServiceRequestStatus.COMPLETED;this.completedAt=Instant.now();}
public Long getId(){return id;}
public RestaurantTable getTable(){return table;}
public StaffMember getAssignedWaiter(){return assignedWaiter;}
public TableServiceRequestType getRequestType(){return requestType;}
public TableServiceRequestStatus getStatus(){return status;}
public Instant getCreatedAt(){return createdAt;}
public Instant getCompletedAt(){return completedAt;}
}