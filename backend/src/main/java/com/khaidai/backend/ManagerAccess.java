package com.khaidai.backend;

import jakarta.servlet.*;
import jakarta.servlet.http.*;

import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.beans.factory.annotation.Value;

@org.springframework.stereotype.Component
public class ManagerAccess extends OncePerRequestFilter {

    private final Map<String,String> roles=new HashMap<>();

    private final Map<String,String> names=new HashMap<>();

    private final String owner;

    @org.springframework.beans.factory.annotation.Autowired
    @org.springframework.context.annotation.Lazy
    OwnerCenter center;

    public ManagerAccess(

        @Value("${khaidai.admin.api-key:}")
        String owner,

        @Value("${KHAIDAI_MANAGERS:}")
        String config

    ){

        this.owner=owner;

        if(config.isBlank()) return;

        for(String item:config.split(",",-1)){

            String[] f=Roles.parse(item,roles);

            if(
                f.length!=2 ||
                !f[0].matches("[a-z][a-z0-9_-]{1,31}") ||
                f[0].equals("owner") ||
                !f[1].matches("[0-9a-f]{64}") ||
                names.containsValue(f[0]) ||
                names.putIfAbsent(f[1],f[0])!=null
            ){

                throw new IllegalArgumentException(
                    "Invalid KHAIDAI_MANAGERS configuration"
                );
            }
        }
    }

    public static String actor(){

        var r=RequestContextHolder.getRequestAttributes();

        return r==null
            ?"owner"
            :Objects.toString(
                r.getAttribute("kd.manager",0),
                "owner"
            );
    }

    @Override
    protected void doFilterInternal(

        HttpServletRequest req,
        HttpServletResponse res,
        FilterChain chain

    ) throws java.io.IOException,ServletException {

        String key=req.getHeader("X-Admin-Key");

        if(
            key!=null &&
            key.startsWith("KDS-") &&
            !key.equals(owner) &&
            !req.getRequestURI().equals("/api/admin/owner/logout")
        ){

            res.setHeader("Cache-Control","no-store");

            var u=center.session(key);

            if(u==null){
                chain.doFilter(req,res);
                return;
            }

            if(!Roles.allow(
                u.role(),
                req.getMethod(),
                req.getRequestURI()
            )){
                res.setStatus(403);
                return;
            }

            req.setAttribute(
                "kd.manager",
                "desk."+u.name()
            );

            req.setAttribute("kd.role",u.role());

            chain.doFilter(

                new HttpServletRequestWrapper(req){

                    public String getHeader(String h){

                        return "X-Admin-Key".equalsIgnoreCase(h)
                            ?owner
                            :super.getHeader(h);
                    }

                    public Enumeration<String> getHeaders(String h){

                        return "X-Admin-Key".equalsIgnoreCase(h)
                            ?Collections.enumeration(List.of(owner))
                            :super.getHeaders(h);
                    }
                },

                res
            );

            return;
        }

        if(key!=null){

            res.setHeader(
                "Cache-Control",
                "no-store"
            );
        }

        if(
            key==null ||
            names.isEmpty() ||
            owner.isBlank() ||
            !key.matches("[0-9a-f]{64}")
        ){

            chain.doFilter(req,res);
            return;
        }

        String name;

        try{

            name=names.get(

                HexFormat.of().formatHex(

                    MessageDigest
                        .getInstance("SHA-256")
                        .digest(
                            key.getBytes(
                                StandardCharsets.UTF_8
                            )
                        )
                )
            );

        }catch(java.security.NoSuchAlgorithmException e){

            throw new ServletException(e);
        }

        if(name==null || key.equals(owner)){

            chain.doFilter(req,res);
            return;
        }

        String role=roles.get(name);

        if(
            !Roles.allow(
                role,
                req.getMethod(),
                req.getRequestURI()
            )
        ){
            res.setStatus(403);
            return;
        }

        req.setAttribute("kd.role",role);

        req.setAttribute("kd.manager",name);

        chain.doFilter(

            new HttpServletRequestWrapper(req){

                @Override
                public String getHeader(String h){

                    return "X-Admin-Key".equalsIgnoreCase(h)
                        ?owner
                        :super.getHeader(h);
                }

                @Override
                public Enumeration<String> getHeaders(
                    String h
                ){

                    return "X-Admin-Key".equalsIgnoreCase(h)
                        ?Collections.enumeration(
                            List.of(owner)
                        )
                        :super.getHeaders(h);
                }
            },

            res
        );
    }
}
