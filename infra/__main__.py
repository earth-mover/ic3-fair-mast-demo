"""The FAIR-MAST IC3 demo on one EC2 instance in the default VPC. Modelled on ic3-hls-demo/infra.

Caddy serves https://<elastic ip>.sslip.io (Let's Encrypt) and proxies to `python -m app.server` on
127.0.0.1. Basic auth is a stack setting applied by `just deploy` (it writes the Caddyfile), not by
user-data, so turning it on or off never replaces the instance. SSH only through an EC2 Instance
Connect Endpoint. The instance role can only read the store's prefix (the store and STFC are public
anyway). The app is shipped separately (`just deploy`).
"""

from __future__ import annotations

import json

import pulumi
import pulumi_aws as aws

from userdata import Params, render

cfg = pulumi.Config()
bucket = cfg.get("bucket") or "em-sandbox-public-eu"
prefix = (cfg.get("prefix") or "fair-mast-ic3/level2").strip("/")
instance_type = cfg.get("instanceType") or "m7i.large"
memory_max = cfg.get("serverMemoryMax") or "7G"
region = aws.get_region().region
availability_zone = cfg.get("availabilityZone") or f"{region}a"
# The provider applies these to every resource, except an instance's root volume.
default_tags = pulumi.Config("aws").require_object("defaultTags")["tags"]

vpc = aws.ec2.get_vpc(default=True)
subnet = aws.ec2.get_subnet(vpc_id=vpc.id, availability_zone=availability_zone, default_for_az=True)
ami = aws.ssm.get_parameter(name="/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64").value

# ---------------------------------------------------------------- network

instance_sg = aws.ec2.SecurityGroup(
    "instance", vpc_id=vpc.id, description="ic3-fair-mast-demo instance: HTTP(S) from anywhere, SSH from the EICE"
)
eice_sg = aws.ec2.SecurityGroup("eice", vpc_id=vpc.id, description="ic3-fair-mast-demo EC2 Instance Connect Endpoint")

for port in (80, 443):
    for family, cidr in (("v4", {"cidr_ipv4": "0.0.0.0/0"}), ("v6", {"cidr_ipv6": "::/0"})):
        aws.vpc.SecurityGroupIngressRule(
            f"instance-{port}-{family}",
            security_group_id=instance_sg.id,
            ip_protocol="tcp",
            from_port=port,
            to_port=port,
            **cidr,
        )
aws.vpc.SecurityGroupIngressRule(
    "instance-ssh-from-eice",
    security_group_id=instance_sg.id,
    referenced_security_group_id=eice_sg.id,
    ip_protocol="tcp",
    from_port=22,
    to_port=22,
)
for family, cidr in (("v4", {"cidr_ipv4": "0.0.0.0/0"}), ("v6", {"cidr_ipv6": "::/0"})):
    aws.vpc.SecurityGroupEgressRule(
        f"instance-egress-{family}", security_group_id=instance_sg.id, ip_protocol="-1", **cidr
    )
aws.vpc.SecurityGroupEgressRule(
    "eice-ssh-to-instance",
    security_group_id=eice_sg.id,
    referenced_security_group_id=instance_sg.id,
    ip_protocol="tcp",
    from_port=22,
    to_port=22,
)

eice = aws.ec2transitgateway.InstanceConnectEndpoint(
    "eice", subnet_id=subnet.id, security_group_ids=[eice_sg.id], preserve_client_ip=False
)

# ---------------------------------------------------------------- IAM (read-only)

role = aws.iam.Role(
    "instance",
    assume_role_policy=json.dumps(
        {
            "Version": "2012-10-17",
            "Statement": [
                {"Effect": "Allow", "Principal": {"Service": "ec2.amazonaws.com"}, "Action": "sts:AssumeRole"}
            ],
        }
    ),
)
aws.iam.RolePolicy(
    "repository-read",
    role=role.id,
    policy=json.dumps(
        {
            "Version": "2012-10-17",
            "Statement": [
                {"Effect": "Allow", "Action": "s3:GetObject", "Resource": f"arn:aws:s3:::{bucket}/{prefix}/*"},
                {
                    "Effect": "Allow",
                    "Action": "s3:ListBucket",
                    "Resource": f"arn:aws:s3:::{bucket}",
                    "Condition": {"StringLike": {"s3:prefix": [prefix, f"{prefix}/*"]}},
                },
            ],
        }
    ),
)
profile = aws.iam.InstanceProfile("instance", role=role.name)

# ---------------------------------------------------------------- instance

eip = aws.ec2.Eip("demo", domain="vpc", tags={"Name": "ic3-fair-mast-demo"})
hostname = eip.public_ip.apply(lambda ip: ip.replace(".", "-") + ".sslip.io")

user_data = pulumi.Output.all(hostname, eip.public_ip).apply(
    lambda a: render(Params(hostname=a[0], public_ip=a[1], repo_url=f"s3://{bucket}/{prefix}", memory_max=memory_max))
)

instance = aws.ec2.Instance(
    "demo",
    ami=ami,
    instance_type=instance_type,
    subnet_id=subnet.id,
    vpc_security_group_ids=[instance_sg.id],
    iam_instance_profile=profile.name,
    user_data=user_data,
    # user-data only runs on first boot: a changed one needs a new instance (then `just deploy` again).
    user_data_replace_on_change=True,
    metadata_options={"http_endpoint": "enabled", "http_tokens": "required", "http_put_response_hop_limit": 1},
    root_block_device={"volume_size": 30, "volume_type": "gp3", "encrypted": True, "tags": default_tags},
    tags={"Name": "ic3-fair-mast-demo"},
    # A newer AL2023 AMI shouldn't replace the instance; dnf-automatic keeps it patched.
    opts=pulumi.ResourceOptions(ignore_changes=["ami"]),
)
aws.ec2.EipAssociation("demo", allocation_id=eip.allocation_id, instance_id=instance.id)

pulumi.export("url", hostname.apply(lambda h: f"https://{h}"))
pulumi.export("hostname", hostname)
pulumi.export("instanceId", instance.id)
pulumi.export("publicIp", eip.public_ip)
