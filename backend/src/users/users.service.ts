import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserStatus } from './schemas/user.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  findById(id: string) {
    return this.userModel.findById(id);
  }

  findByIdWithPassword(id: string) {
    return this.userModel.findById(id).select('+passwordHash');
  }

  findByEmailWithPassword(email: string) {
    return this.userModel.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  }

  existsByEmail(email: string) {
    return this.userModel.exists({ email: email.toLowerCase() });
  }

  create(data: Partial<User>) {
    return this.userModel.create(data);
  }

  updateProfile(id: string, data: UpdateProfileDto) {
    const update = { ...data, ...(data.phone === '' ? { phone: null } : {}) }; // '' clears the phone
    return this.userModel.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
  }

  deactivate(id: string) {
    return this.userModel.findByIdAndUpdate(
      id,
      { $set: { status: UserStatus.DEACTIVATED } },
      { new: true },
    );
  }
}
